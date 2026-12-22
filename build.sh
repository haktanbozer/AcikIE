#!/usr/bin/env bash
# Dağıtım zip'ini üretir: dist/AcikIE.zip (Windows, Linux veya macOS'ta .NET 8 SDK ile çalışır).
set -euo pipefail
cd "$(dirname "$0")"
for bits in 32 64; do dotnet build host/AcikIE.Host.csproj -c Release -p:Bits=$bits --nologo; done
rm -rf dist
mkdir -p dist/AcikIE/host dist/AcikIE/scripts
cp host/bin/32/AcikIE.Host.exe{,.config} host/bin/64/AcikIE.Host64.exe{,.config} dist/AcikIE/host/
cp -r extension dist/AcikIE/
cp install/*.cmd README.md LICENSE dist/AcikIE/
cp install/*.ps1 install/*.psm1 dist/AcikIE/scripts/
if command -v zip >/dev/null; then (cd dist && zip -qr AcikIE.zip AcikIE); fi
