#!/usr/bin/env python3
"""Only read expected IDs and sanitized records. No runtime payload reads."""
from pathlib import Path
import csv, hashlib, json, sys

base=Path(__file__).resolve().parent
selection=base/'phase08b-cases.tsv'
assert hashlib.sha256(selection.read_bytes()).hexdigest()=='2c9feb1bc0d69ae513f86812fb5494d6752afaf0bef493a2066dc95f4b32cb5b'
expected={r['stock_id']:r['file_and_full_title'] for r in csv.DictReader(selection.open(newline='',encoding='utf-8'),delimiter='\t')}
assert len(expected)==8
if sys.argv[1]=='list-input':
 print('\n'.join(expected.values()))
 raise SystemExit(0)
mode=sys.argv[1]; raw=Path(sys.argv[2]).read_bytes()
r=[json.loads(x) for x in raw.splitlines()]; c=r[0]; rows=c['cases']
assert c['event']=='collect' and c['workers']==1 and len(rows)==8 and {x['id']:x['key'] for x in rows}==expected
assert all(x['retries']==1 and x['expected']=='passed' and x['timeout_ms']==30000 for x in rows)
assert mode=='list-verify'
assert len(r)==2 and r[1]['event']=='finish' and r[1]['status']=='passed'
print(f'collection=8/8 sha256={hashlib.sha256(raw).hexdigest()}')
