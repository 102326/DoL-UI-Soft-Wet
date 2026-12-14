"""Package only runtime files from this build. Never include test HTML, profiles or receipts."""
from hashlib import sha256
from pathlib import Path
import json
import zipfile

root = Path(__file__).parent / 'dist' / 'mods'
sums = []
for name in ('StoneFreeHost', 'DoLGameUI'):
    folder = root / name
    boot = json.loads((folder / 'boot.json').read_bytes())
    members = ['boot.json', *boot['scriptFileList'], *boot['additionFile']]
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
    sums.append(sha256(target.read_bytes()).hexdigest() + '  ' + target.name)
manifest = '\n'.join(sums) + '\n'
(root / 'SHA256SUMS.txt').write_bytes(manifest.encode('ascii'))
print(manifest)
