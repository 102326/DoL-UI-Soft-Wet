"""Package only runtime files from this build. Never include test HTML, profiles or receipts."""
from hashlib import sha256
from pathlib import Path
import json
import sys
import zipfile

def package(root: Path, name: str):
    folder = root / name
    boot = json.loads((folder / 'boot.json').read_bytes())
    assert boot['name'] == name
    assert boot['dependenceInfo'] == [{'modName': 'ModLoader', 'version': '^2.102.0'}]
    members = ['boot.json', *boot['scriptFileList'], *boot['tweeFileList'], *boot['additionFile']]
    assert len(members) == len(set(members))
    if name == 'SoftWetNext':
        assert boot['scriptFileList'] == ['soft-wet-next.host.js', 'soft-wet-next.js']
        assert (folder / 'soft-wet-next.host.js').read_bytes() == (root / 'StoneFreeNext' / 'stone-free-next.js').read_bytes()
        tiles = [f'ribbons/{kind}.webp' for kind in ('rain', 'snow', 'fog', 'condensation')]
        assert boot['additionFile'] == ['README.md', 'Vue-LICENSE.txt', *tiles] and not boot['imgFileList']
        for file in tiles:
            assert (folder / file).read_bytes() == (Path(__file__).parent / 'weather' / file).read_bytes()
    else:
        assert len(boot['scriptFileList']) == 1
    target = root / f"{name}-{boot['version']}.mod.zip"
    with zipfile.ZipFile(target, 'w') as z:
        for member in members:
            info = zipfile.ZipInfo(member)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, (folder / member).read_bytes(), zipfile.ZIP_DEFLATED, 9)
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None and z.namelist() == members
        assert all(z.read(m) == (folder / m).read_bytes() for m in members)
    return sha256(target.read_bytes()).hexdigest() + '  ' + target.name


groups = {'mods': ('StoneFreeNext', 'SoftWetNext')}
if '--examples' in sys.argv:
    groups['examples'] = ('SFTravelNotes', 'SFPlainReader')
for group, names in groups.items():
    folder = Path(__file__).parent / 'dist' / group
    manifest = '\n'.join(package(folder, name) for name in names) + '\n'
    (folder / 'SHA256SUMS.txt').write_bytes(manifest.encode('ascii'))
    print(manifest)
