"""Package only runtime files from this build. Never include test HTML, profiles or receipts."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import re
import sys
import zipfile

source = Path(__file__).resolve().parent
scripts = {
    'StoneFreeNext': ['stone-free-next.js'],
    'SoftWetNext': ['soft-wet-next.host.js', 'soft-wet-next.js'],
    'SFTravelNotes': ['sf-travel-notes.js'],
    'SFPlainReader': ['sf-plain-reader.js'],
}

def package(root: Path, name: str):
    def require(valid, reason):
        # This is a build boundary. Python -O must not discard any checks.
        if not valid:
            raise ValueError(f'{name}: {reason}')

    folder = root / name
    manifest = (folder / 'boot.json').read_bytes()
    boot = json.loads(manifest)
    version = boot['version']
    require(re.fullmatch(r'\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:\.\d+)?)?', version), 'version')
    require(boot['name'] == name, 'name')
    require(boot['dependenceInfo'] == [{'modName': 'ModLoader', 'version': '^2.102.0'}], 'dependenceInfo')
    guide = 'TEST_UI.md' if name == 'SoftWetNext' else 'TEST_PAIR.md'
    extra = {'README.md': source / 'docs' / guide}
    twees = ['notes.twee'] if name == 'SFTravelNotes' else []
    if name == 'SoftWetNext':
        for kind in ('rain', 'snow', 'fog'):
            file = f'ribbons/{kind}.webp'
            extra[file] = source / 'weather' / file
    lists = dict(scriptFileList=scripts[name], tweeFileList=twees,
                 additionFile=list(extra), styleFileList=[], imgFileList=[])
    for key, value in lists.items():
        require(boot[key] == value, key)
    files = [*scripts[name], *twees, *extra]
    data = {'boot.json': manifest, **{f: (folder / f).read_bytes() for f in files}}
    require(len(data) == len(files) + 1, 'duplicate member')
    if name == 'SoftWetNext':
        script = data['soft-wet-next.js']
        for pkg in ('lit', 'lit-html', 'lit-element', '@lit/reactive-element'):
            notice = (source / 'node_modules' / pkg / 'LICENSE').read_bytes()
            require(b'/*! ' + pkg.encode() + b'\n' + notice + b'*/' in script, 'Lit license ' + pkg)
        require(data['soft-wet-next.host.js'] == (root / 'StoneFreeNext/stone-free-next.js').read_bytes(),
                'embedded Host differs from StoneFreeNext')
    for file, original in extra.items():
        require(data[file] == original.read_bytes(), file)
    for file in twees:
        require(data[file] == (source / 'examples' / file).read_bytes(), file)
    target = root / f'{name}-{version}.mod.zip'
    stream = BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        for member, content in data.items():
            info = zipfile.ZipInfo(member)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, content, zipfile.ZIP_DEFLATED, 9)
    with zipfile.ZipFile(stream) as z:
        require(z.testzip() is None and z.namelist() == list(data), 'ZIP members')
        for member, content in data.items():
            require(z.read(member) == content, f'ZIP readback {member}')
    return target, stream.getvalue()


def main():
    groups = {'mods': ('StoneFreeNext', 'SoftWetNext')}
    if '--examples' in sys.argv:
        groups['examples'] = ('SFTravelNotes', 'SFPlainReader')
    for group, names in groups.items():
        folder = source / 'dist' / group
        # Validate both inputs before replacing either archive.
        archives = [package(folder, name) for name in names]
        lines = []
        for target, payload in archives:
            target.write_bytes(payload)
            if target.read_bytes() != payload:
                raise OSError(f'ZIP readback {target.name}')
            lines.append(sha256(payload).hexdigest() + '  ' + target.name)
        manifest = '\n'.join(lines) + '\n'
        (folder / 'SHA256SUMS.txt').write_bytes(manifest.encode('ascii'))
        print(manifest)


if __name__ == '__main__':
    main()
