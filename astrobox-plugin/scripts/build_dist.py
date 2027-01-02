"""Build the Rust component and bundle the single-page UI with the AstroBox V5 SDK."""
import argparse
import json
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--release', action='store_true')
parser.add_argument('--package', action='store_true')
parser.add_argument('--target', default='wasm32-wasip2', choices=['wasm32-wasip2'])
parser.add_argument('--out', type=Path)
args = parser.parse_args()
manifest = json.loads((root/'manifest.json').read_text(encoding='utf8'))
sdk = root/'node_modules/@astrobox/plugin-v5/bin/astrobox-pack.js'
if not sdk.exists():
    raise SystemExit('Install the AstroBox V5 SDK first (see README.md)')
profile = 'release' if args.release else 'debug'
subprocess.run(['cargo', 'build', '--locked', '--target', args.target, '--profile', 'release' if args.release else 'dev',
                '--target-dir', 'target'], cwd=root, check=True)
output = (args.out or root/'target'/f"liyh-ai-companion-{manifest['version']}-api5-{profile}.abp").resolve()
output.parent.mkdir(exist_ok=True, parents=True)
with tempfile.TemporaryDirectory(dir=root/'target') as stage:
    project = Path(stage)
    for f in ['manifest.json',manifest['icon']]:
        shutil.copyfile(root/f,project/f)
    shutil.copytree(root/'web',project/'web')
    wasm = root/'target'/args.target/profile/manifest['entry']
    shutil.copyfile(wasm,project/manifest['entry'])
    subprocess.run(['node',sdk,'pack','.', '--web','web/index.html','--out',output],cwd=project,check=True)
    with zipfile.ZipFile(output) as pkg:
        assert pkg.testzip() is None
        assert set(pkg.namelist()) == {'manifest.json',manifest['icon'],manifest['entry'],manifest['web_entry']}
        assert pkg.read(manifest['entry']) == wasm.read_bytes()
        assert b'astrobox:psys-web-v5/backend' in wasm.read_bytes()
        assert b'__ASTROBOX_WEB_SESSION__' in pkg.read(manifest['web_entry'])
print(output)
