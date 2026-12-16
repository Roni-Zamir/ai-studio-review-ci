"""Optional, user-initiated chat-completions relay for AI Studio (local server only).

Nothing here runs unless the user presses Send in the Ask AI dialog. The user's key arrives in a request
header, is used for that one upstream call and is never stored, logged or echoed. Targets must be https
and resolve only to public addresses (the connection is pinned to the checked address). No redirects.
"""
from __future__ import annotations

import http.client
import ipaddress
import json
import socket
import ssl
import threading
import time
from urllib.parse import urlsplit

MAX_REQUEST_BYTES = 200 * 1024
MAX_RESPONSE_BYTES = 400 * 1024
MAX_TOKENS_CAP = 8192
DEFAULT_MAX_TOKENS = 4096
TIMEOUT_SECONDS = 90
COOLDOWN_SECONDS = 2.0
MAX_MESSAGES = 6
MAX_MODEL_LEN = 120
MAX_KEY_LEN = 400

_gate = threading.Lock()
_last_finished = [0.0]


class AiProxyError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


class _Nets:
    nets = (ipaddress.ip_network('64:ff9b::/96'), ipaddress.ip_network('fec0::/10'))

    def __contains__(self, ip):
        return any(ip in n for n in self.nets)


_BLOCKED_V6 = _Nets()


def _public_ip(addr: str) -> bool:
    ip = ipaddress.ip_address(addr)
    if ip.version == 6 and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    if ip.version == 6 and (ip in _BLOCKED_V6):
        return False
    return ip.is_global and not ip.is_multicast


def parse_base_url(base_url: object, allow_loopback: bool = False):
    """Return (scheme, host, port, path_prefix). https only; http only for loopback when a test allows it."""
    if not isinstance(base_url, str) or not base_url or len(base_url) > 300:
        raise AiProxyError('bad-url', 'Provider address is missing or too long')
    if any(ord(c) < 33 or ord(c) > 126 for c in base_url):
        raise AiProxyError('bad-url', 'Provider address has invalid characters')
    parts = urlsplit(base_url)
    try:
        port = parts.port
    except ValueError:
        raise AiProxyError('bad-url', 'Provider address has an invalid port')
    if parts.username or parts.password or parts.query or parts.fragment or not parts.hostname:
        raise AiProxyError('bad-url', 'Provider address must be a plain https address without credentials, query or fragment')
    if parts.scheme == 'https':
        pass
    elif parts.scheme == 'http' and allow_loopback:
        pass
    else:
        raise AiProxyError('bad-url', 'Provider address must start with https://')
    prefix = parts.path.rstrip('/')
    if '..' in prefix or '//' in prefix or '%' in prefix:
        raise AiProxyError('bad-url', 'Provider path is not allowed')
    return parts.scheme, parts.hostname, port or (443 if parts.scheme == 'https' else 80), prefix


def resolve_public(host: str, port: int, resolver=None, allow_loopback: bool = False) -> str:
    """Resolve once and return one address, refusing any non-public answer. The caller connects to this exact address."""
    resolver = resolver or socket.getaddrinfo
    try:
        infos = resolver(host, port, type=socket.SOCK_STREAM)
    except OSError:
        raise AiProxyError('dns', 'Provider address could not be resolved', 502)
    addrs = [i[4][0] for i in infos]
    if not addrs:
        raise AiProxyError('dns', 'Provider address could not be resolved', 502)
    for a in addrs:
        try:
            ok = _public_ip(a)
        except ValueError:
            ok = False
        if not ok and not allow_loopback:
            raise AiProxyError('blocked-address', 'Provider address resolves to a private or local network and was refused', 400)
    return addrs[0]


class _PinnedHTTPSConnection(http.client.HTTPSConnection):
    def __init__(self, host, ip, port, timeout):
        super().__init__(host, port, timeout=timeout, context=ssl.create_default_context())
        self._ip = ip

    def connect(self):
        sock = socket.create_connection((self._ip, self.port), self.timeout)
        self.sock = self._context.wrap_socket(sock, server_hostname=self.host)


class _PinnedHTTPConnection(http.client.HTTPConnection):
    def __init__(self, host, ip, port, timeout):
        super().__init__(host, port, timeout=timeout)
        self._ip = ip

    def connect(self):
        self.sock = socket.create_connection((self._ip, self.port), self.timeout)


def validate_request(payload: object) -> dict:
    if not isinstance(payload, dict):
        raise AiProxyError('bad-request', 'Request must be a JSON object')
    model = payload.get('model')
    if not isinstance(model, str) or not model.strip() or len(model) > MAX_MODEL_LEN or any(ord(c) < 32 for c in model):
        raise AiProxyError('bad-request', 'Model name is missing or invalid')
    messages = payload.get('messages')
    if not isinstance(messages, list) or not 1 <= len(messages) <= MAX_MESSAGES:
        raise AiProxyError('bad-request', 'Messages must be a short list')
    clean = []
    for m in messages:
        if not isinstance(m, dict) or m.get('role') not in ('system', 'user', 'assistant') or not isinstance(m.get('content'), str) or not m['content'].strip():
            raise AiProxyError('bad-request', 'Each message needs a role and text')
        clean.append({'role': m['role'], 'content': m['content']})
    mt = payload.get('max_tokens', DEFAULT_MAX_TOKENS)
    if isinstance(mt, bool) or not isinstance(mt, int) or mt < 1:
        raise AiProxyError('bad-request', 'max_tokens is invalid')
    return {'model': model.strip(), 'messages': clean, 'max_tokens': min(mt, MAX_TOKENS_CAP), 'stream': False}


def _scrub(text: str, key: str) -> str:
    text = text.replace(key, '[key]') if key else text
    return text[:300]


def relay(base_url: str, key: object, payload: object, *, allow_loopback: bool = False, resolver=None, timeout: float = TIMEOUT_SECONDS, cooldown: float = COOLDOWN_SECONDS) -> dict:
    """One chat-completions call. Returns {'text': str, 'model': str|None, 'usage': dict|None}."""
    if not isinstance(key, str) or not key.strip() or len(key) > MAX_KEY_LEN or any(ord(c) < 33 or ord(c) > 126 for c in key):
        raise AiProxyError('bad-key', 'API key is missing or has invalid characters')
    key = key.strip()
    body = validate_request(payload)
    raw = json.dumps(body, ensure_ascii=False).encode('utf-8')
    if len(raw) > MAX_REQUEST_BYTES:
        raise AiProxyError('too-large', 'Request is larger than the limit of %d KB' % (MAX_REQUEST_BYTES // 1024), 413)
    scheme, host, port, prefix = parse_base_url(base_url, allow_loopback)
    ip = resolve_public(host, port, resolver, allow_loopback)
    if not _gate.acquire(blocking=False):
        raise AiProxyError('busy', 'Another AI call is already running', 429)
    try:
        wait = _last_finished[0] + cooldown - time.monotonic()
        if wait > 0:
            raise AiProxyError('cooldown', 'Wait a moment before the next AI call', 429)
        deadline = time.monotonic() + timeout
        conn = (_PinnedHTTPSConnection if scheme == 'https' else _PinnedHTTPConnection)(host, ip, port, timeout)
        try:
            conn.request('POST', prefix + '/chat/completions', body=raw, headers={'Content-Type': 'application/json', 'Accept': 'application/json', 'Authorization': 'Bearer ' + key, 'User-Agent': 'ai-studio-local/1'})
            resp = conn.getresponse()
            chunks, got = [], 0
            while got <= MAX_RESPONSE_BYTES:
                left = deadline - time.monotonic()
                if left <= 0:
                    raise socket.timeout('total deadline')
                if conn.sock is not None:
                    conn.sock.settimeout(left)
                chunk = resp.read1(min(8192, MAX_RESPONSE_BYTES + 1 - got))
                if not chunk:
                    break
                chunks.append(chunk); got += len(chunk)
            data = b''.join(chunks)
        except (OSError, http.client.HTTPException, ssl.SSLError) as exc:
            raise AiProxyError('network', 'Could not reach the provider (%s)' % type(exc).__name__, 502)
        finally:
            conn.close()
        if len(data) > MAX_RESPONSE_BYTES:
            raise AiProxyError('too-large', 'Provider reply is larger than the limit of %d KB' % (MAX_RESPONSE_BYTES // 1024), 502)
        if 300 <= resp.status < 400:
            raise AiProxyError('redirect', 'Provider tried to redirect; redirects are not followed', 502)
        try:
            doc = json.loads(data.decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            doc = None
        if resp.status != 200:
            detail = ''
            if isinstance(doc, dict):
                err = doc.get('error')
                detail = err.get('message') if isinstance(err, dict) and isinstance(err.get('message'), str) else (err if isinstance(err, str) else '')
            raise AiProxyError('provider-%d' % resp.status, ('Provider refused the call (HTTP %d)' % resp.status) + ((': ' + _scrub(detail, key)) if detail else ''), 502)
        try:
            text = doc['choices'][0]['message']['content']
        except (TypeError, KeyError, IndexError):
            raise AiProxyError('bad-reply', 'Provider reply was not in chat-completions format', 502)
        if not isinstance(text, str):
            raise AiProxyError('bad-reply', 'Provider reply had no text', 502)
        usage = doc.get('usage') if isinstance(doc.get('usage'), dict) else None
        return {'text': text, 'model': doc.get('model') if isinstance(doc.get('model'), str) else None, 'usage': usage}
    finally:
        _last_finished[0] = time.monotonic()
        _gate.release()
