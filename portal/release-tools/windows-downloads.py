"""Assemble the companion and installer together after building both on Windows."""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
win = root / 'windows'
dest = root / 'downloads'
version = json.loads((root/'package.json').read_text())['version']
launcher = 'Silent-MultiProfile-Windows.exe'
installer = f'Silent-MultiProfile-Setup-{version}.exe'
sources = ('Program.cs', 'Browser.cs', 'PortalClient.cs', 'PortalWindow.cs',
           'BrowserPackages.cs', 'EmbeddedSdk.cs', 'DesktopShell.cs',
           'AndroidDevices.cs', 'build.ps1', 'PortalIcon.ps1', 'public/icon-192.png', 'SamplePage.mjs', 'setup/build.ps1',
           'setup/Setup.cs', 'setup/ci-install.ps1', 'setup/README.md')
docs = ('README.md', 'ANDROID.md')
digest = lambda data: hashlib.sha256(data).hexdigest()

def read_win(f):
    if f == 'public/icon-192.png':
        icon = root/f
        if icon.is_symlink() or not icon.resolve().is_relative_to(root.resolve()):
            raise ValueError('Unexpected portal icon path')
        return icon.read_bytes()
    p = win/f
    if p.is_symlink() or not p.resolve().is_relative_to(win.resolve()):
        raise ValueError(f)
    return p.read_bytes()

def check_pe(data):
    if not (256 < len(data) <= 5*1024**2 and data.startswith(b'MZ')):
        raise ValueError('Missing or oversized Windows executable')
    pos = int.from_bytes(data[60:64], 'little')
    if pos < 64 or data[pos:pos+4] != b'PE\0\0':
        raise ValueError('Missing PE header')

def archive(files):
    target = io.BytesIO()
    with zipfile.ZipFile(target, 'w') as out:
        for name, data in sorted(files.items()):
            info = zipfile.ZipInfo(name, (2026,12,22,0,0,0))
            info.external_attr = 0o100644 << 16
            out.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(target) as verify:
        if verify.testzip() or any(verify.read(n) != b for n,b in files.items()):
            raise ValueError('ZIP verification failed')
    return target.getvalue()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--setup', required=True, type=Path, help='Tested installer built from windows/setup')
    parser.add_argument('--launcher', type=Path, default=win/'dist'/launcher)
    args = parser.parse_args()
    app, setup = args.launcher.read_bytes(), args.setup.read_bytes()
    png = read_win('public/icon-192.png')
    for data in (app, setup):
        check_pe(data)
        if not png or png not in data:
            raise ValueError('Missing portal artwork in compiled executable')
    if setup == app:
        raise ValueError('Select an installer and the companion it installs')
    doc_files = {n:read_win(n) for n in docs}
    payload = {
        f'portal-windows-source-{version}.zip': archive({**doc_files, **{n:read_win(n) for n in sources}}),
        f'portal-windows-preview-{version}.zip': archive({launcher:app, **doc_files}),
        installer: setup
    }
    android = root / 'android'
    apk_name = f'Silent-MultiProfile-{version}.apk'
    apk = base64.b64decode((android/'release.apk.b64').read_bytes().strip(), validate=True)
    if (android/'SHA256SUMS').read_text().strip() != digest(apk)+'  '+apk_name:
        raise ValueError('Android release checksum mismatch')
    with zipfile.ZipFile(io.BytesIO(apk)) as z:
        if z.testzip() or not {'AndroidManifest.xml','classes.dex','resources.arsc'} <= set(z.namelist()):
            raise ValueError('Incomplete Android application')
    payload[apk_name] = apk
    entries = [dict(file=n, bytes=len(data), sha256=digest(data)) for n,data in payload.items()]
    payload['manifest.json'] = (json.dumps(dict(version=version,launcherSha256=digest(app),files=entries),indent=2)+'\n').encode()
    dest.mkdir(exist_ok=True)
    if any(p.is_symlink() or p.name not in payload for p in dest.iterdir()):
        raise ValueError('Unexpected downloads directory contents')
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        for n, data in payload.items():
            f = Path(tmp)/n
            f.write_bytes(data)
            if f.read_bytes() != data:
                raise OSError(f'Cannot verify {n}')
        for name in payload:
            os.replace(Path(tmp)/name, dest/name)
    print('Launcher SHA-256', digest(app))
    for entry in entries:
        print(entry['file'], entry['bytes'], entry['sha256'])

if __name__ == '__main__':
    main()
