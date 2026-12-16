"""Check npm root mirrors independently from Git blobs. Never import project code."""
import collections
import functools
import json
from pathlib import Path
import subprocess
import sys

here = Path(__file__).resolve().parent
cache = Path(sys.argv[1]).resolve()
fields = ('metadata/name', 'metadata/version', 'name', 'version', 'dependencies', 'devDependencies',
          'optionalDependencies', 'peerDependencies')
counts = collections.Counter()
events = []


def git(*args):
    return subprocess.check_output(['git', '-C', repo, *args])


@functools.lru_cache(maxsize=256)
def snapshot(ref):
    files = {}
    for item in git('ls-tree', '-rz', ref).split(b'\0'):
        if item:
            meta, name = item.split(b'\t', 1)
            if name.split(b'/')[-1] in (b'package.json', b'package-lock.json'):
                files[name.decode()] = meta.split()[2].decode()
    return files


@functools.lru_cache(maxsize=128)
def obj(oid):
    if not oid:
        return None
    try:
        data = json.loads(git('cat-file', 'blob', oid).decode('utf-8-sig'))
        if isinstance(data, dict):
            return data
    except (ValueError, RecursionError):
        pass
    return None


def state(files, name, lock, field):
    if name not in files and lock not in files:
        return 'retired'
    package, data = obj(files.get(name)), obj(files.get(lock))
    if package is None or data is None:
        return 'unknown'
    if field.startswith('metadata/'):
        field = field.split('/')[1]
        root = data
    elif isinstance(data.get('packages'), dict):
        root = data['packages'].get('')
    else:
        return 'unknown'
    if not isinstance(root, dict):
        return 'unknown'
    if field not in package or field not in root:
        return 'missing'
    return 'equal' if package[field] == root[field] else 'different'


pins = json.loads((here.parent / 'bench/merges.json').read_text())
for line, pin in zip((here / 'v0.3.0.jsonl').read_text().splitlines(), pins, strict=True):
    project = pin['project']
    repo = cache / project.replace('/', '--')
    snapshot.cache_clear()
    obj.cache_clear()
    record = json.loads(line)
    assert record['project'] == project
    for row, (actual, target, source) in zip(record['rows'], pin['merges'], strict=True):
        assert row[0] == actual
        if row[1] != 'REVIEW':
            continue
        counts['reviews'] += 1
        base = git('merge-base', '--all', target, source).decode().split()
        assert len(base) == 1
        old, new = snapshot(base[0]), snapshot(actual)
        for name in sorted(old):
            if name.split('/')[-1] != 'package.json':
                continue
            lock = name[:-len('package.json')] + 'package-lock.json'
            if lock not in old or all(old[p] == new.get(p) for p in (name, lock)):
                continue
            counts['changedPairs'] += 1
            for field in fields:
                if state(old, name, lock, field) != 'equal':
                    continue
                result = state(new, name, lock, field)
                counts[result] += 1
                if result != 'equal':
                    events.append(dict(project=project, actual=actual, file=name, field=field,
                                       target=state(snapshot(target), name, lock, field),
                                       source=state(snapshot(source), name, lock, field),
                                       candidate=result))
print(json.dumps(dict(counts=counts, events=events), indent=2))
