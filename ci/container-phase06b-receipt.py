#!/usr/bin/env python3
"""Host-only validation for files written by the untrusted test container."""
import csv, hashlib, json, math, os, stat, sys
from pathlib import Path

HERE=Path(__file__).resolve().parent
LIMIT=32*1024
FINISH={'passed','failed','timedout','interrupted'}
RESULT={'passed','failed','timedOut','skipped','interrupted'}

PREFLIGHT={
    'identity':'non-root identity',
    'mount-boundary':'isolated source and socket boundary',
    'loopback':'loopback-only network devices',
    'ipv4-routes':'IPv4 routes',
    'ipv6-routes':'IPv6 routes',
    'credential-environment':'credential-free environment',
    'scratch-home':'private scratch HOME',
    'node-version':'Node version',
    'python-version':'Python version',
    'python-packages':'Python package versions',
    'playwright-version':'Playwright version',
    'chromium-path':'Chromium executable path',
    'chromium-version':'Chromium version',
    'headless-path':'headless Chromium executable path',
    'headless-version':'headless Chromium version',
    'source-integrity':'exact staged source hashes',
}


def marker_result(data):
    if data==b'isolated-stock-preflight=pass\n':
        return (0,'Container preflight PASS: isolation and scoped toolchain verified.')
    for verdict,desc in (('checking','stopped while checking'),('failed','failed')):
        for slug,stage in PREFLIGHT.items():
            if data==f'isolated-stock-preflight={verdict}:{slug}\n'.encode('ascii'):
                return (66,f'Container preflight {desc}: {stage}.')
    return (66,'Container preflight: missing or invalid fixed-enum diagnostic.')


PROGRESS={
    'selection-file':'case selection file generation',
    'app-workdir':'isolated app working directory',
    'collection':'Playwright collection invocation',
    'collection-parity':'exact 13-ID collection parity check',
    'reporter-probe':'isolated reporter construction and fixed smoke receipt',
    'webserver-readiness':'standalone stock webServer loopback readiness and cleanup',
    'browser-launch':'isolated stock headless Chromium launch and close',
    'execution':'Playwright test invocation',
}


def progress_result(data, directory):
    if data==b'isolated-stock-progress=pass\n':
        return (0,'Post-preflight command completed; check the separate typed 13-case receipt.')
    for state,desc in (('checking','stopped while checking'),('failed','failed')):
        for slug,label in PROGRESS.items():
            if data!=f'isolated-stock-progress={state}:{slug}\n'.encode('ascii'):
                continue
            detail=''
            if slug=='execution':
                try:
                    boot=safe_read(directory,'reporter-boot.txt',96)
                    detail=(' Actual runner reporter initialization seen.' if boot==b'actual-run-reporter=initialized\n' else ' No validated actual runner reporter initialization.')
                except (ValueError,OSError):
                    detail=' No validated actual runner reporter initialization.'
                try:
                    raw=safe_read(directory,'run.jsonl',LIMIT)
                    render(raw)  # validate every field before deriving the typed count
                    count=len({r['id'] for r in (json.loads(line,object_pairs_hook=pairs) for line in raw.splitlines()) if r['event']=='start'})
                    detail+=f' Validated test-start IDs: {count}/13.'
                except (ValueError,OSError,TypeError,KeyError,UnicodeError):
                    detail+=' No validated test-start receipt.'
            return (66,f'Post-preflight {desc}: {label}.{detail}')
    return (66,'Post-preflight: missing or invalid fixed-enum diagnostic.')


def need(ok):
    if not ok:
        raise ValueError('Invalid sanitized phase receipt')


def safe_read(directory, name, limit):
    parent=os.open(directory,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW|os.O_CLOEXEC)
    try:
        fd=os.open(name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK|os.O_CLOEXEC,dir_fd=parent)
        try:
            a=os.fstat(fd)
            need(stat.S_ISREG(a.st_mode) and a.st_nlink==1 and a.st_uid==os.getuid() and 0<a.st_size<=limit)
            buf=bytearray()
            while len(buf)<=limit:
                part=os.read(fd,min(8192,limit+1-len(buf)))
                if not part:break
                buf.extend(part)
            b=os.fstat(fd)
            need((a.st_dev,a.st_ino,a.st_size,a.st_mtime_ns,a.st_ctime_ns,a.st_nlink)==(b.st_dev,b.st_ino,b.st_size,b.st_mtime_ns,b.st_ctime_ns,b.st_nlink) and len(buf)==a.st_size)
            return bytes(buf)
        finally:os.close(fd)
    finally:os.close(parent)


def pairs(xs):
    out=dict(xs); need(len(out)==len(xs)); return out


def keys(r,*names):
    need(type(r) is dict and set(r)==set(names))


def integer(i,lo,hi):
    need(type(i) is int and lo<=i<=hi)


def render(data, *, require_complete=False):
    selection=HERE/'phase06b-cases.tsv'
    need(hashlib.sha256(selection.read_bytes()).hexdigest()=='3108a474810a4a3e9fbecf2cbbeda77da913d8feb58e4893ded0a722e84ce719')
    expected={r['stock_id']:r['file_and_full_title'] for r in csv.DictReader(selection.open(newline='',encoding='utf-8'),delimiter='\t')}
    need(len(expected)==13 and data.endswith(b'\n'))
    # Collection + at most two paired attempts per case + final status.
    rows=data.splitlines(); need(1<=len(rows)<=54)
    rec=[json.loads(x,object_pairs_hook=pairs) for x in rows]
    first=rec[0]; keys(first,'event','workers','cases'); need(first['event']=='collect'); integer(first['workers'],1,1)
    need(type(first['cases']) is list and len(first['cases'])==13)
    found={}
    for c in first['cases']:
        keys(c,'id','key','retries','timeout_ms','expected'); i=c['id']; need(type(i) is str and i in expected and i not in found)
        need(c['key']==expected[i] and c['expected']=='passed'); integer(c['retries'],1,1); integer(c['timeout_ms'],30000,30000); found[i]=c['key']
    need(found==expected)
    started=set(); ends={}; finish='incomplete'
    for j,r in enumerate(rec[1:],1):
        need(type(r) is dict and type(r.get('event')) is str)
        typ=r['event']
        if typ in ('start','end'):
            if typ=='start':keys(r,'event','id','retry','at_ms')
            else:keys(r,'event','id','retry','status','expected','duration_ms')
            i=r['id']; k=r['retry']; need(type(i) is str and i in expected); integer(k,0,1); idx=(i,k)
            if typ=='start':
                integer(r['at_ms'],0,9007199254740991); need(idx not in started)
                if k==1:need((i,0) in ends and ends[(i,0)][0] not in ('passed','skipped'))
                started.add(idx)
            else:
                need(idx in started and idx not in ends and type(r['status']) is str and r['status'] in RESULT and r['expected']=='passed')
                integer(r['duration_ms'],0,2400000); ends[idx]=(r['status'],r['duration_ms'])
        elif typ=='error': keys(r,'event')
        elif typ=='finish':
            keys(r,'event','status','duration_ms'); need(j==len(rec)-1 and type(r['status']) is str and r['status'] in FINISH)
            # Playwright FullResult.duration is a finite number, not necessarily an integer.
            duration=r['duration_ms']
            need(type(duration) in (int,float) and 0<=duration<=2400000 and math.isfinite(duration))
            finish=r['status']
        else:need(False)
    all_passed=all(any(ends.get((i,k),(None,))[0]=='passed' for k in (0,1)) for i in expected)
    if finish=='passed':need(all_passed)
    if require_complete:
        need(finish=='passed' and all_passed and started==set(ends))
    out=['### Phase 6B container: synthetic transitions, entrance readiness and speaker notes receipt','',f'Selection SHA-256: {hashlib.sha256((HERE/"phase06b-cases.tsv").read_bytes()).hexdigest()}',f'Sanitized journal SHA-256: {hashlib.sha256(data).hexdigest()}',f'Runner finish: {finish}']
    for i in expected:
        out.append(i)
        for k in (0,1):
            if (i,k) in ends:
                st,ms=ends[i,k]; out.append(f'- attempt {k+1}: {st} ({ms} ms)')
            elif (i,k) in started:out.append(f'- attempt {k+1}: interrupted or inconclusive')
        if (i,0) not in started:out.append('- no recorded attempt')
    return '\n'.join(out)


if __name__=='__main__':
    try:
        need(len(sys.argv)==3)
        if sys.argv[1]=='marker':
            try:
                report=marker_result(safe_read(sys.argv[2],'preflight.txt',128))
            except (ValueError,OSError):
                report=(66,'Container preflight: missing or invalid fixed-enum diagnostic.')
            print(report[1]); raise SystemExit(report[0])
        elif sys.argv[1]=='progress':
            try:
                result=progress_result(safe_read(sys.argv[2],'progress.txt',128),sys.argv[2])
            except (ValueError,OSError):
                result=(66,'Post-preflight: missing or invalid fixed-enum diagnostic.')
            print(result[1]); raise SystemExit(result[0])
        elif sys.argv[1]=='summary':print(render(safe_read(sys.argv[2],'run.jsonl',LIMIT)))
        elif sys.argv[1]=='complete':
            render(safe_read(sys.argv[2],'run.jsonl',LIMIT),require_complete=True)
            print('Terminal typed Phase 6B receipt validated: 13/13 case passes.')
        else:need(False)
    except (ValueError, OSError, TypeError, KeyError, UnicodeError):
        print('Container receipt missing or invalid; no untrusted content was published.',file=sys.stderr)
        raise SystemExit(66)
