"""Collect an offline test set without modifying any of the independent builds."""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from zipfile import ZipFile


root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
adapters = ('ModHub', 'MapleBirch', 'NPCAvatars', 'CheatExtended', 'DeadwoodReblooms')


def checked(condition, label):
    if not condition:
        raise ValueError(label)


def digest(data):
    return sha256(data).hexdigest()


def collect(compat, report=None):
    files = {}
    records = {}

    def include(source, name, scripts, extra=(), folder=''):
        build = source / name
        boot = json.loads((build / 'boot.json').read_bytes())
        version = boot['version']
        checked(re.fullmatch(r'\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?', version), name)
        checked(boot == dict(name=name, version=version, scriptFileList=scripts,
                            additionFile=['README.md', *extra], styleFileList=[], imgFileList=[],
                            tweeFileList=[], dependenceInfo=[dict(modName='ModLoader', version='^2.102.0')]),
                f'Unexpected manifest for {name}')
        archive = f'{name}-{version}.mod.zip'
        data = (source / archive).read_bytes()
        checksum = source / (name + '.sha256' if name.startswith('SoftWetCompat-') else 'SHA256SUMS.txt')
        checked(checksum.read_text('ascii').splitlines().count(f'{digest(data)}  {archive}') == 1, archive)
        with ZipFile(BytesIO(data)) as z:
            allowed = ['boot.json', *scripts, 'README.md', *extra]
            checked(sorted(z.namelist()) == sorted(allowed), f'Unexpected members in {archive}')
            for member in allowed:
                checked(z.read(member) == (build / member).read_bytes(), f'{archive} / {member}')
            records[name] = dict(name=name, version=version, zip=digest(data),
                                 scripts=[dict(file=s, sha256=digest(z.read(s))) for s in scripts])
        files[folder + archive] = data

    images = ['ribbons/' + kind + '.webp' for kind in ('rain', 'snow', 'fog')]
    include(dist / 'mods', 'SoftWetNext', ['soft-wet-next.host.js', 'soft-wet-next.js'], images)
    include(dist / 'mods', 'StoneFreeNext', ['stone-free-next.js'], folder='authors/')
    checked(records['SoftWetNext']['scripts'][0]['sha256'] == records['StoneFreeNext']['scripts'][0]['sha256'],
            'Embedded and standalone Stone Free scripts differ')
    ui = dist / 'mods' / 'SoftWetNext'
    script = (ui / 'soft-wet-next.js').read_bytes()
    for pkg in ('lit', 'lit-html', 'lit-element', '@lit/reactive-element'):
        notice = (root / 'node_modules' / pkg / 'LICENSE').read_bytes()
        checked(b'/*! ' + pkg.encode() + b'\n' + notice + b'*/' in script, 'Lit license ' + pkg)
    guide = (ui / 'README.md').read_bytes()
    checked(guide == (root / 'docs/TEST_UI.md').read_bytes(), 'Rebuild the main package after editing the guide')
    for mod in adapters:
        include(compat, 'SoftWetCompat-' + mod, ['soft-wet-compat-' + mod.lower() + '.js'], folder='compat/')
    for image in images:
        checked((ui / image).read_bytes() == (root / 'weather' / image).read_bytes(), image)
    if report:
        proof = json.loads(report.read_bytes())
        expected = proof['expected']
        checked(len(expected) == len(records) and records == {m['name']: m for m in expected},
                'ZIP or runtime script differs from the supplied Loader report')
        checked(any(s.startswith('Completed 20 uninterrupted cycles') for s in proof['events']),
                'Expected a completed stability report')

    files['README.md'] = guide
    files['SHA256SUMS.txt'] = ''.join(f'{digest(data)}  {name}\n' for name, data in sorted(files.items())).encode('ascii')
    key = records['SoftWetNext']['version'] + '-' + digest(files['SHA256SUMS.txt'])[:12]
    return key, files


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('compat', type=Path, help='dist directory of the separate Compat checkout')
    parser.add_argument('--report', type=Path, help='also compare against a completed --stability Loader report')
    args = parser.parse_args()
    key, files = collect(args.compat, args.report)
    target = dist / 'candidates' / key
    if not target.exists():
        target.mkdir(parents=True)
        for name, data in files.items():
            path = target / name
            path.parent.mkdir(exist_ok=True)
            with path.open('xb') as f:
                f.write(data)
    present = {p.relative_to(target).as_posix(): p.read_bytes() for p in target.rglob('*') if p.is_file()}
    checked(present == files, f'Existing files differ. No files were replaced in {target}')
    print(target.relative_to(root))
    print(files['SHA256SUMS.txt'].decode('ascii'), end='')


if __name__ == '__main__':
    main()
