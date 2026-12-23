"""Export the portal, deployment payload, source, and checksums from one clean CI checkout."""
import hashlib
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

base = Path(__file__).resolve().parents[1]
if Path.cwd() != base:
    raise RuntimeError('Run from the portal directory')
web = Path('../MultiProfile-1.1.0-Browser-Center-Hostinger.zip')
src = Path('../Silent-MultiProfile-Browser-Center-Source.zip')
prefix = 'Silent-MultiProfile-Production/'
manifest = json.loads(Path('downloads/manifest.json').read_bytes())
repo = Path(subprocess.check_output(
    ['git', 'rev-parse', '--show-toplevel'], cwd=base
).decode().strip()).resolve()
source = (repo / 'portal').resolve()
if not source.is_dir():
    raise RuntimeError('Expected the checked-out portal source directory')
source_prefix = source.relative_to(repo).as_posix() + '/'
tracked = subprocess.check_output(
    ['git', '-C', str(repo), 'ls-files', '--cached', '-z', '--', 'portal']
).decode().split('\0')
names = {n[len(source_prefix):] for n in tracked if n.startswith(source_prefix)}
names.update(f.as_posix() for f in Path('dist').rglob('*') if f.is_file())
names.update(f.as_posix() for f in Path('downloads').iterdir())
def check(n):
    p = Path(n)
    if (not p.is_file() or p.is_symlink() or not p.resolve().is_relative_to(base)
            or any(d in p.parts for d in ('.git', 'node_modules', '.ssh', '__pycache__'))
            or p.suffix.lower() in {'.pfx', '.p12', '.pem', '.key', '.log', '.pyc', '.bak', '.jks', '.keystore', '.dpapi', '.p8', '.pk8'}
            or ('.env' in p.name and n != '.env.example') or p.name in {'.npmrc', 'id_rsa'}):
        raise ValueError('Unexpected source file ' + n)
    return p.read_bytes()
for n in ('package-lock.json', 'src/backend/index.mjs', 'windows/Browser.cs', 'android/AndroidManifest.xml', 'android/src/MainActivity.java', 'android/release.apk.b64', 'windows/setup/Setup.cs',
          '.github/workflows/production.yml', 'dist/index.html', 'database/schema.sql', '.env.example'):
    if n not in names:
        raise ValueError('Missing source ' + n)
with ZipFile(web) as z:
    if z.testzip() or any(n not in names or z.read(n) != check(n) for n in z.namelist()):
        raise ValueError('Hostinger payload differs from source')
with ZipFile(src, 'w') as z:
    for n in sorted(names):
        entry = ZipInfo(prefix+n, (2026,12,22,0,0,0))
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, check(n), compress_type=ZIP_DEFLATED)
with ZipFile(src) as z:
    if z.testzip() or len(z.namelist()) != len(names) or any(z.read(prefix+n) != check(n) for n in names):
        raise ValueError('Source archive does not match checkout')
    print('PASS source archive and complete Hostinger payload', len(names), 'files')
files = [src, web] + [Path('downloads')/f['file'] for f in manifest['files']]
sums = ''.join(hashlib.sha256(f.read_bytes()).hexdigest() + '  ' +
               (f.name if f in (src, web) else 'portal/' + f.as_posix()) + '\n' for f in files)
Path('../BROWSER-CENTER-SHA256SUMS.txt').write_text(sums, encoding='ascii')
print(sums)
