"""Independent reference checks. Read Git objects only. Never run project code."""
import json
import subprocess as sp
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
cache = Path(sys.argv[1])
pins = here / 'external-pins.json'
if pins.exists():
    projects = json.loads(pins.read_text())
else:
    projects = {p.name.replace('--', '/'): sp.check_output(
        ['git', '-C', p, 'rev-parse', 'HEAD'], text=True).strip()
        for p in sorted(cache.iterdir()) if p.is_dir()}
    pins.write_text(json.dumps(projects, indent=2) + '\n')


def git(*args):
    return sp.check_output(['git', '-C', repo, *args]).decode()


def manifest(rev):
    raw = git('show', rev + ':package.json')
    return json.loads(raw.lstrip('\ufeff'))


rows = []
for project, tip in projects.items():
    repo = cache / project.replace('/', '--')
    for kind, params in [('merge', ['--min-parents=2', '--max-parents=2']),
                         ('update', ['--no-merges', '--max-parents=1'])]:
        commits = git('log', '--first-parent', '--format=%H %P', '-n', '15',
                      *params, tip, '--', *(['package.json'] if kind == 'update' else [])).splitlines()
        for entry in commits:
            if len(entry.split()) < 2:
                continue
            actual, target, *other = entry.split()
            if kind == 'update':
                target = git('rev-parse', actual+'^').strip()
            expected = []
            if all(git('ls-tree', ref, '--', 'package.json') for ref in [target, actual]):
                old, new = manifest(target), manifest(actual)
                for k in ['engines', 'exports', 'main', 'type', 'peerDependencies']:
                    if old.get(k) != new.get(k) or (k in new) != (k in old):
                        expected.append(k)
            rows.append(dict(project=project, actual=actual, target=target,
                             source=other[0] if other else actual, kind=kind,
                             tree=git('rev-parse', actual+'^{tree}').strip(), expected=sorted(expected)))
print(json.dumps(rows))
