#!/usr/bin/env python3
"""Allowlisted source staging and stopped-container inspection. No case executes here."""
import csv, hashlib, json, re, shutil, sys
from pathlib import Path


def require(ok, msg):
    if not ok:
        raise SystemExit(msg)


def stage(root, dst):
    source = root / 'ci/phase03a-source.sha256'
    rows = [line.split('  ', 1) for line in source.read_text().splitlines()]
    require(len(rows) == len({x[1] for x in rows}) == 75, 'Wrong stock source manifest scope')
    paths = []
    for digest, name in rows:
        p=Path(name); f=root/p
        require(not p.is_absolute() and '..' not in p.parts and '.git' not in p.parts and len(p.parts)>2 and p.parts[:2]==('apps','presentation-studio'),'Unexpected stock source path')
        require(f.is_file() and f.resolve().is_relative_to(root) and not f.is_symlink(),'Unexpected source symlink or missing source')
        require(hashlib.sha256(f.read_bytes()).hexdigest()==digest,'Stock source digest differs')
        paths.append(p)
    require({p.name for p in paths if p.parts[:3]==('apps','presentation-studio','e2e')}==
            {'present-advance.spec.cjs','present-delivery-keys.spec.cjs','present-help.spec.cjs','visible-editor-route.cjs','visible-present-bootstrap.cjs'},
            'Unexpected Phase 3A test source scope')
    paths.extend(map(Path,['ci/phase03a-source.sha256','ci/phase03a-cases.tsv','ci/record-phase01.cjs','ci/verify-phase03a.py','ci/container-phase03a-inner.sh','ci/container-phase01-server-ready.py','ci/container-phase01-startup.cjs']))
    for p in paths:
        f=root/p
        require(f.is_file() and f.resolve().is_relative_to(root) and not f.is_symlink(),'Unexpected control source')
        target=dst/p; target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(f,target)
    (dst/'apps/presentation-studio/test-results').mkdir()
    require(len(paths)==82 and not (dst/'.git').exists(),'Unexpected isolated source scope')
    require(len(list(csv.DictReader((dst/'ci/phase03a-cases.tsv').open(),delimiter='\t')))==15,'Unexpected selection row count')
    print('Staged 75 checked sources and seven declared controls; no checkout metadata.')


def inspect(file, work, node, py, image, user):
    rows=json.loads(Path(file).read_text()); require(len(rows)==1,'Unexpected container cardinality')
    r=rows[0]; h=r['HostConfig']; c=r['Config']
    require(r['State']['Status']=='created' and r['State']['Running'] is False,'Container not stopped before launch check')
    require(h['NetworkMode']=='none' and h['ReadonlyRootfs'] is True and h['Privileged'] is False,'Wrong network or rootfs privilege')
    require(h.get('CapDrop')==['ALL'] and not h.get('CapAdd') and h.get('SecurityOpt')==['no-new-privileges=true'],'Capability/security policy differs')
    require(h.get('IpcMode')=='private' and h.get('PidMode') in ('','private') and not h.get('GroupAdd'),'Unexpected IPC/PID exposure or groups')
    require(h.get('PidsLimit')==512 and h.get('ShmSize')==512*1024*1024,'Resource policy differs')
    require(c['User']==user and int(user.split(':',1)[0])>0 and c['Image']==image,'Incorrect non-root identity or image digest')
    require(c['Entrypoint']==['/bin/bash'] and c['Cmd']==['/src/ci/container-phase03a-inner.sh'],'Unexpected entrypoint')
    require(not any(h.get(k) for k in ('Binds','Devices','DeviceRequests','ExtraHosts','PortBindings','PublishAllPorts','VolumesFrom','Links')),'Unexpected legacy mount/device/network override')
    expected_env={'PATH':'/runtime/node/bin:/runtime/python/bin:/usr/bin:/bin','LANG':'C.UTF-8','LC_ALL':'C.UTF-8','HOME':'/work/home','TMPDIR':'/tmp','PYTHONHOME':'/runtime/python','PYTHONPATH':'/runtime/pylibs','PYTHONNOUSERSITE':'1','LD_LIBRARY_PATH':'/runtime/python/lib','NODE_PATH':'/runtime/pw/node_modules','PLAYWRIGHT_BROWSERS_PATH':'/ms-playwright','CI':'1','AI_STUDIO_AI_PROXY':'0','AI_STUDIO_AI_DIRECT':'0'}
    pairs=[v.split('=',1) for v in c.get('Env',[])]
    require(all(len(v)==2 for v in pairs) and len(pairs)==len({v[0] for v in pairs}) and dict(pairs)==expected_env,'Exact container environment differs')
    want={'/src':(work+'/src',False),'/runtime/node':(node,False),'/runtime/python':(py,False),'/runtime/pylibs':(work+'/pylibs',False),'/runtime/pw':(work+'/pw',False),'/receipt':(work+'/receipt',True)}
    mounts=r.get('Mounts',[]); binds=[m for m in mounts if m['Type']=='bind']
    require(len(binds)==len(want) and {m['Destination']:(m['Source'],m['RW']) for m in binds}==want,'Exact bind mount allowlist differs')
    require(all(m['Type'] in ('bind','tmpfs') for m in mounts),'Unexpected volume or socket mount')
    uid,gid=user.split(':',1)
    want_tmp={'/tmp':'rw,nosuid,nodev,exec,mode=1777,size=1073741824','/work':f'rw,nosuid,nodev,exec,mode=0700,uid={uid},gid={gid},size=1073741824','/src/apps/presentation-studio/test-results':f'rw,nosuid,nodev,noexec,mode=0700,uid={uid},gid={gid},size=536870912'}
    tmp=h.get('Tmpfs',{}); require(set(tmp)==set(want_tmp) and all(sorted(v.split(','))==sorted(want_tmp[k].split(',')) for k,v in tmp.items()),'Exact volatile mount flags differ')
    mounted_tmp=[m['Destination'] for m in mounts if m['Type']=='tmpfs']
    require(len(mounted_tmp)==len(set(mounted_tmp)) and set(mounted_tmp)<=set(want_tmp),'Unexpected attached tmpfs or duplicate')
    require(all(m.get('Propagation','') in ('rprivate','private','') for m in binds),'Unexpected bind propagation')
    require(set(r.get('NetworkSettings',{}).get('Networks',{}))<= {'none'},'Unexpected attached network')
    print('Stopped container isolation verified: exact image, no network or inherited env, known mounts, sanitized receipt only writable on host.')


if __name__=='__main__':
    if len(sys.argv)==4 and sys.argv[1]=='stage': stage(*(Path(x).resolve() for x in sys.argv[2:]))
    elif len(sys.argv)==8 and sys.argv[1]=='inspect': inspect(*sys.argv[2:])
    else: raise SystemExit('Invalid preflight request')
