#!/usr/bin/env python3
"""Bounded, loopback-only readiness probe for the exact stock webServer command."""
import http.client
import os
import signal
import socket
import subprocess
import time
from pathlib import Path

APP=Path('/src/apps/presentation-studio')


def port_open():
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex(('127.0.0.1',8765))==0


def healthy():
    c=http.client.HTTPConnection('127.0.0.1',8765,timeout=0.3)
    try:
        c.request('GET','/api/health')
        r=c.getresponse(); r.read(512)
        return r.status==200
    except (OSError,http.client.HTTPException):
        return False
    finally:c.close()


def main():
    if port_open():return 66
    # Exact `python3 server.py`, same working directory and environment as stock.
    p=subprocess.Popen(['python3','server.py'],cwd=APP,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
    ok=False
    deadline=time.monotonic()+30.0
    try:
        while p.poll() is None and time.monotonic()<deadline:
            if healthy():ok=True;break
            time.sleep(0.1)
    finally:
        if p.poll() is None:
            try:os.killpg(p.pid,signal.SIGTERM)
            except ProcessLookupError:pass
            try:p.wait(timeout=2)
            except subprocess.TimeoutExpired:
                try:os.killpg(p.pid,signal.SIGKILL)
                except ProcessLookupError:pass
                p.wait(timeout=2)
    return 0 if ok and not port_open() else 66


if __name__=='__main__':
    try:raise SystemExit(main())
    except (OSError,subprocess.SubprocessError):raise SystemExit(66)
