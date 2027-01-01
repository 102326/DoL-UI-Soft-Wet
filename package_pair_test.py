"""After build:examples, run with python -OO package_pair_test.py as well."""
from hashlib import sha256
import json
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
import unittest

from package_pair import package, source


class PairTest(unittest.TestCase):
    def test_rebuilt_bytes(self):
        for group, names in (('mods', ('StoneFreeNext', 'SoftWetNext')),
                             ('examples', ('SFTravelNotes', 'SFPlainReader'))):
            folder = source / 'dist' / group
            lines = []
            for name in names:
                target, data = package(folder, name)
                self.assertEqual(target.read_bytes(), data, target.name)
                lines.append(sha256(data).hexdigest() + '  ' + target.name)
            self.assertEqual((folder / 'SHA256SUMS.txt').read_bytes(), ('\n'.join(lines) + '\n').encode('ascii'))

    def test_untrusted_members_and_mismatches(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            for name in ('StoneFreeNext', 'SoftWetNext'):
                copytree(source / 'dist/mods' / name, root / name)
            ui = root / 'SoftWetNext'
            boot = ui / 'boot.json'
            current = boot.read_bytes()
            for key, value in [
                ('name', 'other'), ('version', '../outside'), ('dependenceInfo', []),
                ('scriptFileList', ['duplicate.js'] * 2), ('tweeFileList', ['unexpected.twee']),
                ('imgFileList', ['ribbons/rain.webp']), ('styleFileList', ['extra.css']),
                ('additionFile', ['README.md', 'private.txt'])
            ]:
                with self.subTest(key=key):
                    boot.write_text(json.dumps({**json.loads(current), key: value}), encoding='utf8')
                    with self.assertRaisesRegex(ValueError, key):
                        package(root, 'SoftWetNext')
            boot.write_bytes(current)
            script = ui / 'soft-wet-next.js'
            original = script.read_bytes()
            script.write_bytes(original.replace(b'/*! lit\n', b'/*! broken\n', 1))
            with self.assertRaisesRegex(ValueError, 'Lit license'):
                package(root, 'SoftWetNext')
            script.write_bytes(original)
            for name, error in [('soft-wet-next.host.js', 'embedded Host'),
                                ('ribbons/rain.webp', 'ribbons/rain'), ('README.md', 'README')]:
                with self.subTest(member=name):
                    path = ui / name
                    original = path.read_bytes()
                    path.write_bytes(original + b'!')
                    with self.assertRaisesRegex(ValueError, error):
                        package(root, 'SoftWetNext')
                    path.write_bytes(original)


if __name__ == '__main__':
    unittest.main()
