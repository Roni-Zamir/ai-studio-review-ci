"""Fixed loopback-only experimental asset responses. No uploads or path helpers."""
from __future__ import annotations
import base64
import hashlib
import json
from pathlib import Path

ROUTES = {
    '/original-pptx.html': ('original-pptx.html', 'text/html; charset=utf-8'),
    '/original-pptx.css': ('original-pptx.css', 'text/css; charset=utf-8'),
    '/original-pptx-ui.js': ('original-pptx-ui.js', 'text/javascript; charset=utf-8'),
    '/pptx-original-host.js': ('pptx-original-host.js', 'text/javascript; charset=utf-8'),
    '/experimental-original-pptx/runner.html': ('experimental-original-pptx/runner.html', 'text/html; charset=utf-8'),
    '/experimental-original-pptx/zip.js': ('vendor/pptxgenjs/pptxgen.bundle.js', 'text/javascript; charset=utf-8'),
    '/experimental-original-pptx/core.js': ('pptx-original-text.js', 'text/javascript; charset=utf-8'),
    '/experimental-original-pptx/runner.js': ('experimental-original-pptx/runner.js', 'text/javascript; charset=utf-8'),
}
ORIGINAL_ASSET_SHA256 = {"experimental-original-pptx/PINS.json":"527aae2e41d799c1db1da7f1391e99a4527e14d9e41c917ceff73eb5f8ea60e8","experimental-original-pptx/runner.html":"fcfd4e060bd9e0d9261c9b8982e640f952cd50446bbac10850ca511cfd04558d","experimental-original-pptx/runner.js":"17218a42d21a833705c6cb1e79628ee4c0d88e310a0e21a066818c06a4543053","original-pptx-ui.js":"16e1e732be79be6efaf61ac9e5473eaced8a597dba289891f50982437d537144","original-pptx.css":"87d98815a538a38aa3036fe11749db71a0c692910404adfcd310ab531d98f6d7","original-pptx.html":"16a0e87932d42992ca0e192fc78646a619664cbacfa18e5ac3bd3d894ad3b43c","pptx-original-host.js":"172a9f1c82c586c6fd35c8845a1164eddadc24279a710d1b3ec1ef0493515e17","pptx-original-text.js":"1475c4e0d95b7daa08b5c8d0205dc0bfd77a4b4d80d41f0d4cbc8479cf3798fa","vendor/pptxgenjs/pptxgen.bundle.js":"4fb9eac5cfefb213e2d8743c2b7151025f31bfb3f834c73c12062916daa0f3f8"}
MAIN_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

def owns_path(path: str) -> bool:
    return path.startswith('/original-pptx') or path == '/pptx-original-host.js' or path.startswith('/experimental-original-pptx/') or path == '/experimental-original-pptx'

def request_has_framing(headers, folded: bool = False) -> bool:
    """Reject every transfer field, any noncanonical or repeated length, and any obs-fold header."""
    lengths = headers.get_all('Content-Length', [])
    transfers = headers.get_all('Transfer-Encoding', [])
    return folded or bool(transfers) or len(lengths) > 1 or bool(lengths and lengths[0].strip(' \t') != '0')

class _HeaderRecorder:
    """Pass-through reader that notes whether any header line was an obs-fold continuation."""
    def __init__(self, raw):
        self._raw = raw
        self.folded = False

    def readline(self, *args):
        line = self._raw.readline(*args)
        if line[:1] in (b' ', b'\t'):
            self.folded = True
        return line

    def __getattr__(self, name):
        return getattr(self._raw, name)

class ObsFoldGuard:
    """Handler mixin. Some Python builds unfold a continuation line before the headers reach us, so the
    folded form cannot be seen afterwards. Record it while the standard parser reads the headers; the
    parser's request-line checks, line and header-count limits and read timing stay exactly its own."""
    obs_fold = False

    def parse_request(self):
        live = self.rfile
        recorder = self.rfile = _HeaderRecorder(live)
        self.obs_fold = False
        try:
            return super().parse_request()
        finally:
            self.rfile = live
            self.obs_fold = recorder.folded

def asset_response(root: Path, path: str, method: str = 'GET', has_body: bool = False):
    """Return exact verified snapshot bytes, never re-open an asset after checking."""
    common = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': MAIN_CSP}
    if method != 'GET':
        return 405, b'Method not allowed', 'text/plain; charset=utf-8', {**common, 'Allow': 'GET', 'Connection': 'close'}
    if has_body:
        return 400, b'Request body refused', 'text/plain; charset=utf-8', {**common, 'Connection': 'close'}
    if path not in ROUTES:
        return 404, b'Not found', 'text/plain; charset=utf-8', common
    try:
        expected = {part for part, _ in ROUTES.values()} | {'experimental-original-pptx/PINS.json'}
        if set(ORIGINAL_ASSET_SHA256) != expected:
            raise ValueError('pin inventory')
        snapshot = {}
        for part in sorted(expected):
            data = (root / part).read_bytes()
            if hashlib.sha256(data).hexdigest() != ORIGINAL_ASSET_SHA256[part]:
                raise ValueError('asset integrity')
            snapshot[part] = data
        pins = json.loads(snapshot['experimental-original-pptx/PINS.json'])
        if pins['schema'] != 1 or set(pins['assets']) != {'zip.js', 'core.js', 'runner.js'}:
            raise ValueError('pin schema')
        for name in ('zip.js', 'core.js', 'runner.js'):
            part = ROUTES['/experimental-original-pptx/' + name][0]
            if pins['assets'][name]['path'] != part or base64.b64encode(hashlib.sha256(snapshot[part]).digest()).decode() != pins['assets'][name]['sha256']:
                raise ValueError('pin alias')
        html = snapshot['experimental-original-pptx/runner.html']
        if base64.b64encode(hashlib.sha256(html).digest()).decode() != pins['html_sha256']:
            raise ValueError('HTML integrity')
        headers = dict(common)
        if path == '/experimental-original-pptx/runner.html':
            headers['X-Frame-Options'] = 'SAMEORIGIN'
            headers['Content-Security-Policy'] = pins['response_csp']
        elif path in ('/experimental-original-pptx/zip.js', '/experimental-original-pptx/core.js', '/experimental-original-pptx/runner.js'):
            headers['Access-Control-Allow-Origin'] = '*'
        part, mime = ROUTES[path]
        return 200, snapshot[part], mime, headers
    except (OSError, ValueError, KeyError, TypeError):
        return 404, b'Experimental assets unavailable', 'text/plain; charset=utf-8', common
