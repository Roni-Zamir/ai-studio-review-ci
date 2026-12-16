#!/usr/bin/env python3
"""Only read expected IDs and sanitized records. No runtime payload reads."""
from pathlib import Path
import csv, hashlib, json, sys

base=Path(__file__).resolve().parent
selection=base/'phase08a-cases.tsv'
assert hashlib.sha256(selection.read_bytes()).hexdigest()=='df50a5676620f48cecfd24f6bac2248a4dbec1bd815d56d0384fb219d15dddb9'
expected={r['stock_id']:r['file_and_full_title'] for r in csv.DictReader(selection.open(newline='',encoding='utf-8'),delimiter='\t')}
assert len(expected)==11
if sys.argv[1]=='list-input':
 print('\n'.join(expected.values()))
 raise SystemExit(0)
mode=sys.argv[1]; raw=Path(sys.argv[2]).read_bytes()
r=[json.loads(x) for x in raw.splitlines()]; c=r[0]; rows=c['cases']
assert c['event']=='collect' and c['workers']==1 and len(rows)==11 and {x['id']:x['key'] for x in rows}==expected
assert all(x['retries']==1 and x['expected']=='passed' and x['timeout_ms']==30000 for x in rows)
assert mode=='list-verify'
assert len(r)==2 and r[1]['event']=='finish' and r[1]['status']=='passed'
print(f'collection=11/11 sha256={hashlib.sha256(raw).hexdigest()}')
