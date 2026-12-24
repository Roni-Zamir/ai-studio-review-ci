"""Check the public synthetic fixture and case catalog. No product code is used."""
import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path

here = Path(__file__).resolve().parent
fixture = here / 'fixture.html'
catalog = here / 'cases.json'
expected = {
    fixture: '9c103dfee3bca9b4af1a209b2c18fc07fd9e4484e8aabe5f2e2fcc012d12f216',
    catalog: '538e6d9b70bc0bd5aae274a923ae9b33c41736e894cbe4e0bc2388ea043ee460',
}

def check(value, label):
    if not value:
        raise SystemExit(f'FAIL {label}')

for path, digest in expected.items():
    data = path.read_bytes()
    check(len(data) == ({fixture: 1085, catalog: 1190}[path]) and hashlib.sha256(data).hexdigest() == digest, 'fixture and catalog byte pins')

class Fixture(HTMLParser):
    live_tags = 'html header nav main section h1 h2 p button div dialog details summary form title'.split()
    attrs = {'id', 'lang', 'value', 'type', 'hidden', 'aria-label', 'aria-labelledby', 'method', 'charset', 'name', 'content'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.ids = {}
        self.references = []
        self.forms = []

    def handle_starttag(self, tag, raw):
        a = dict(raw)
        check(tag in self.live_tags or tag == 'meta', 'inert HTML allowlist')
        check(len(a) == len(raw) and a.keys() <= self.attrs, 'inert attribute allowlist')
        if tag == 'form':
            check(a == {'method': 'dialog'} and 'dialog' in self.stack, 'local Close form only')
            self.forms.append(tag)
        if 'id' in a:
            check(a['id'] not in self.ids, 'unique fixture IDs')
            self.ids[a['id']] = (tag, a, tuple(self.stack))
        if 'aria-labelledby' in a:
            self.references.append(a['aria-labelledby'])
        if tag != 'meta':
            self.stack.append(tag)

    def handle_endtag(self, tag):
        check(self.stack and self.stack.pop() == tag, 'balanced explicit tags')

parser = Fixture()
parser.feed(fixture.read_text(encoding='ascii'))
parser.close()
check(not parser.stack, 'closed fixture')
check(set(parser.references) == {'test-gallery-heading', 'test-help-heading'} and
      all(parser.ids.get(label, ('',))[0] == 'h2' for label in parser.references), 'fixture label relationships')
for id_, tag in [('test-desktop-help', 'button'), ('test-drawer-help', 'button'), ('test-float', 'button'), ('test-dialog', 'dialog'), ('test-primary', 'button')]:
    check(parser.ids.get(id_, ('',))[0] == tag, 'fixture control contract')
check('hidden' in parser.ids['test-float'][1] and 'hidden' in parser.ids['test-drawer'][1] and len(parser.forms) == 1, 'static fallback states')
check('nav' in parser.ids['test-drawer-help'][2] and 'main' in parser.ids['test-float'][2], 'fixture ownership markers')

obj = json.loads(catalog.read_text(encoding='ascii'))
check(set(obj) == {'subject', 'cases'} and obj['subject'] == 'synthetic Home Help only', 'catalog boundary')
cases = obj['cases']
expected_ids = {'narrow-start', 'end-lane', 'desktop-gutter', 'modal-ownership', 'drawer-resize', 'reentry'}
check(len(cases) == 6 and {row['id'] for row in cases} == expected_ids, 'six exact criteria')
for row in cases:
    check(set(row) == {'id', 'viewport', 'locales', 'check'}, 'catalog row shape')
    check(len(row['viewport']) == 2 and all(type(n) is int and 200 <= n <= 1920 for n in row['viewport']), 'catalog viewport data')
    check(row['locales'] == ['en', 'he'] and isinstance(row['check'], str) and row['check'].strip(), 'catalog locale and criteria')
print('PASS: synthetic fixture pins, static markup, labels, ownership markers and six catalog rows. No browser cases ran.')
