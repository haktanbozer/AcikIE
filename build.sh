#!/usr/bin/env bash
# Dağıtım dosyalarını üretir (.NET 8 SDK ve Python 3 gerekir):
#   dist/AcikIE.zip               betikle kurulum
#   dist/AcikIE-webstore.zip      Chrome Web Store'a yüklenecek eklenti
#   dist/AcikIE-<sürüm>.msi       kurulum paketi (yalnızca wixl varsa: apt install wixl)
set -euo pipefail
cd "$(dirname "$0")"
python=$(command -v python3 || command -v python)
version=${VERSION:-$("$python" -c 'import json; print(json.load(open("extension/manifest.json", encoding="utf-8"))["version"])')}
for bits in 32 64; do dotnet build host/AcikIE.Host.csproj -c Release -p:Bits=$bits -p:Version=$version --nologo; done
rm -rf dist
mkdir -p dist/AcikIE/host dist/AcikIE/scripts
cp host/bin/32/AcikIE.Host.exe{,.config} host/bin/64/AcikIE.Host64.exe{,.config} packaging/kurulum.html dist/AcikIE/host/
cp -r extension dist/AcikIE/
cp install/*.cmd README.md LICENSE dist/AcikIE/
cp install/*.ps1 install/*.psm1 dist/AcikIE/scripts/

command -v zip >/dev/null || exit 0
(cd dist && zip -qr AcikIE.zip AcikIE)

# Mağaza kimliği kendisi verir; "key" alanlı paketi kabul etmez.
cp -r extension dist/webstore
"$python" - <<'PY'
import json
path = "dist/webstore/manifest.json"
manifest = json.load(open(path, encoding="utf-8"))
del manifest["key"]
json.dump(manifest, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
(cd dist/webstore && zip -qr ../AcikIE-webstore.zip .)
rm -r dist/webstore

command -v wixl >/dev/null || exit 0
mkdir dist/msi
cp dist/AcikIE/host/* packaging/*.json LICENSE dist/msi/
cp -r extension dist/msi/
"$python" packaging/make-wxs.py dist/msi "$version" > dist/acikie.wxs
wixl -a x64 -o "dist/AcikIE-$version.msi" dist/acikie.wxs
rm -r dist/msi dist/acikie.wxs
(cd dist && sha256sum AcikIE.zip "AcikIE-$version.msi" > SHA256SUMS.txt)
