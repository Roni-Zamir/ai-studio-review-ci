#!/usr/bin/env python3
"""Only read expected IDs and sanitized records. No runtime payload reads."""
from pathlib import Path
import csv, hashlib, json, sys

base=Path(__file__).resolve().parent
selection=base/'phase01-cases.tsv'
expected={r['stock_id']:r['file_and_full_title'] for r in csv.DictReader(selection.open(newline='',encoding='utf-8'),delimiter='\t')}
assert set(expected)=={
 '23d668923e4d0a2eed55-eafa0720da6a197cb924',
 '23d668923e4d0a2eed55-7dae3a3c37f8563ececd',
 '23d668923e4d0a2eed55-d1c5df7e302fc280097c',
}
if sys.argv[1]=='list-input':
 print('\n'.join(expected.values()))
 raise SystemExit(0)
mode=sys.argv[1]; raw=Path(sys.argv[2]).read_bytes()
r=[json.loads(x) for x in raw.splitlines()]; c=r[0]; rows=c['cases']
assert c['event']=='collect' and c['workers']==1 and len(rows)==3 and {x['id']:x['key'] for x in rows}==expected
assert all(x['retries']==1 and x['expected']=='passed' and x['timeout_ms']==30000 for x in rows)
if mode=='list-verify':
 assert len(r)==2 and r[1]['event']=='finish' and r[1]['status']=='passed'
 print(f'collection=3/3 sha256={hashlib.sha256(raw).hexdigest()}')
 raise SystemExit(0)
assert mode=='summary'
starts={}; ends={}
for row in r[1:]:
 k=row.get('event')
 if k in ('start','end'):
  i=row['id']; j=row['retry']; assert i in expected and j in (0,1)
  ix=(i,j); seen=starts if k=='start' else ends
  assert ix not in seen and (k!='end' or ix in starts); seen[ix]=row
 elif k not in ('finish','error'):raise ValueError('Unknown receipt event')
print('### Phase 1: synthetic benchmark receipt')
print('Selection SHA-256:',hashlib.sha256(selection.read_bytes()).hexdigest())
print('Sanitized journal SHA-256:',hashlib.sha256(raw).hexdigest())
print('Runner finish:',r[-1].get('status','incomplete') if r[-1]['event']=='finish' else 'incomplete')
for i in expected:
 print(i)
 for j in (0,1):
  if (i,j) in ends:
   e=ends[i,j]; status=e['status']; assert status in ('passed','failed','timedOut','skipped','interrupted'); assert isinstance(e['duration_ms'],int)
   print(f'- attempt {j+1}: {status} ({e["duration_ms"]} ms)')
  elif (i,j) in starts: print(f'- attempt {j+1}: interrupted or inconclusive')
 if (i,0) not in starts:print('- no recorded attempt')
