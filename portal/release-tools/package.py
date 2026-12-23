"""Build the Hostinger Node archive from verified project files without local credentials."""
import hashlib
import io
import json
import os
from pathlib import Path
import zipfile
from runpy import run_path
windows = run_path(str(Path(__file__).with_name('windows-downloads.py')))
check_pe, sources, docs, installer, version, digest, launcher, read_win = (
    windows[k] for k in ('check_pe','sources','docs','installer','version','digest','launcher','read_win'))

os.chdir(Path(__file__).resolve().parents[1])
manifest = json.loads(Path('downloads/manifest.json').read_text('utf8'))
source = f'portal-windows-source-{version}.zip'
portable = f'portal-windows-preview-{version}.zip'
apk = f'Silent-MultiProfile-{version}.apk'
if (manifest['version'] != version or len(manifest['files']) != 4 or
        {row['file'] for row in manifest['files']} != {apk,source,portable,installer}):
    raise ValueError('Incorrect downloads manifest')
for row in manifest['files']:
    name = row['file']
    data = (Path('downloads')/name).read_bytes()
    if len(data) != row['bytes'] or digest(data) != row['sha256']:
        raise ValueError(f'Wrong file size or digest for {name}')
    if name == apk:
        if Path('android/SHA256SUMS').read_text().strip() != digest(data)+'  '+name:
            raise ValueError('Android release differs from signed package')
        continue
    if name == installer:
        check_pe(data)
        continue
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        expected = docs + (sources if name == source else (launcher,))
        if z.testzip() or sorted(z.namelist()) != sorted(expected):
            raise ValueError('Unexpected ZIP entries')
        for item in expected:
            if item == launcher:
                check_pe(z.read(item))
                if digest(z.read(item)) != manifest.get('launcherSha256'):
                    raise ValueError('Unexpected companion digest')
            elif read_win(item) != z.read(item):
                raise ValueError('Windows sources have changed. Rebuild the companion and setup packages.')
names = ['index.html','package.json','package-lock.json','tsconfig.json','vite.config.ts']
for d in ('src/backend','src/frontend','src/components','src/pages','src/middleware','src/database','src/services','public','database','tests','scripts','dist','downloads'):
    names.extend(p.as_posix() for p in Path(d).rglob('*') if p.is_file())
if set(p.name for p in Path('downloads').iterdir()) != {apk,source,portable,installer,'manifest.json'}:
    raise ValueError('Unexpected downloads directory contents')
# The full source and portable archives are for the repository only.
names = [n for n in names if n not in ('downloads/'+source, 'downloads/'+portable)]
for n in names:
    p = Path(n)
    if ('.env' in n or 'node_modules' in n or p.suffix.lower() in {'.key','.pem','.log','.pfx','.gz','.pyc'} or
            p.is_symlink() or not p.resolve().is_relative_to(Path.cwd()) or
            (p.suffix.lower()=='.exe' and n!='downloads/'+installer)):
        raise ValueError('Unexpected package file '+n)
html = Path('dist/index.html').read_text('utf8')
for asset in ('app.js','style.css'):
    if '/'+asset+'?v='+digest((Path('dist')/asset).read_bytes())[:12] not in html:
        raise ValueError('Stale asset reference')
out = Path(f'../MultiProfile-{version}-Browser-Center-Hostinger.zip')
with zipfile.ZipFile(out, 'w') as z:
    for n in sorted(set(names)):
        info = zipfile.ZipInfo(n, (2026,12,22,0,0,0))
        info.external_attr = 0o100644 << 16
        z.writestr(info, Path(n).read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(out) as z:
    if z.testzip() or any(z.read(n)!=Path(n).read_bytes() for n in names):
        raise ValueError('Package verification failed')
    print(len(z.namelist()), out.stat().st_size, hashlib.sha256(out.read_bytes()).hexdigest())
