#!/usr/bin/env bash
# Dağıtım zip'ini üretir: dist/AcikIE.zip (Windows, Linux veya macOS'ta .NET 8 SDK ile çalışır).
set -euo pipefail
cd "$(dirname "$0")"
dotnet build host/AcikIE.Host.csproj -c Release --nologo
rm -rf dist
mkdir -p dist/AcikIE/host dist/AcikIE/scripts
cp host/bin/Release/net48/AcikIE.Host.exe host/bin/Release/net48/AcikIE.Host.exe.config dist/AcikIE/host/
cp -r extension dist/AcikIE/
cp install/*.cmd README.md LICENSE dist/AcikIE/
cp install/*.ps1 install/*.psm1 dist/AcikIE/scripts/
if command -v zip >/dev/null; then (cd dist && zip -qr AcikIE.zip AcikIE); fi
