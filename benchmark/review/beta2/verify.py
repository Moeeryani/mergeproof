"""Validate the 55 former gaps and independent external records offline."""
from collections import Counter
import json
from pathlib import Path
import subprocess
import sys

here = Path(__file__).resolve().parent


def read(name):
    return [json.loads(line) for line in (here / name).read_text().splitlines()]


events = {r['actual']: r for r in json.loads((here / 'details.json').read_text())}
prior = read('../beta1/candidate.jsonl')
candidate = read('candidate.jsonl')
status = Counter()
changes = []
inputs = Counter()
warnings = Counter()
for old, new in zip(prior, candidate, strict=True):
    assert old['project'] == new['project']
    for a, b in zip(old['rows'], new['rows'], strict=True):
        sha = b[0]
        assert sha == a[0]
        assert b[1] in ('BLOCK', 'REVIEW') and b[3] == b[4] == 0, b
        status[b[1]] += 1
        if a[1] != 'error':
            assert (a[2], a[5], a[6]) == (b[2], b[5], b[6]), (a, b)
        item = events.get(sha, {})
        views = item.get('views', [])
        for view in views:
            assert not view['gaps']
            inputs.update(view['inputs'])
            warnings.update(e['code'] for d in view['diagnostics'] for e in d['errors'])
        if a[1] == 'error':
            bases = sorted(v['base'] for v in views)
            assert len(set(bases)) == len(bases) == 2
            if len(sys.argv) > 1:
                repo = Path(sys.argv[1]) / old['project'].replace('/', '--')
                actual = subprocess.check_output(['git', '-C', repo, 'merge-base', '--all',
                                                  sha+'^1', sha+'^2'], text=True)
                assert bases == sorted(actual.splitlines())
        if a[1] in ('INCOMPLETE', 'error'):
            changes.append(dict(project=old['project'], sha=sha, before=a[1], after=b[1],
                                data=any(v['inputs'] for v in views),
                                diagnostics=any(v['diagnostics'] for v in views)))
assert len(changes) == 55 and sum(status.values()) == 2000
external = read('external.jsonl')
assert len(external) == len({r['actual'] for r in external}) == 166
assert all(r['found'] == r['expected'] and not r['gaps'] for r in external)
print(json.dumps(dict(verdicts=status, inputsAcrossBaseViews=inputs,
                      diagnosticsAcrossBaseViews=warnings, external=Counter(r['kind'] for r in external),
                      externalFieldChanges=sum(len(r['expected']) for r in external),
                      formerGaps=changes), indent=2))
