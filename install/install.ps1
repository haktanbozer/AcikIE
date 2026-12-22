#Requires -Version 5.1
<#
.SYNOPSIS
  AcikIE'yi bu bilgisayardaki TÜM Windows kullanıcıları için kurar (yönetici izni gerekir).
#>
param([Parameter(Mandatory)][string]$Source)

$ErrorActionPreference = 'Stop'
Import-Module "$PSScriptRoot\common.psm1" -Force
Assert-Administrator

$exe = Join-Path $Source 'host\AcikIE.Host.exe'
$extension = Join-Path $Source 'extension'
foreach ($path in $exe, (Join-Path $extension 'manifest.json')) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Kurulum dosyası eksik: $path (zip'in tamamını çıkarın)" }
}

Stop-AcikIEHost
Remove-AcikIEFiles

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
Copy-Item -Path (Join-Path $Source 'host\*') -Destination $InstallDir -Recurse
Copy-Item -Path $extension -Destination (Join-Path $InstallDir 'extension') -Recurse
# İnternetten indirilen dosya işareti kalırsa Windows programı engelleyebilir.
Get-ChildItem -LiteralPath $InstallDir -Recurse -File | Unblock-File

$manifest = [ordered]@{
    name            = $HostName
    description     = 'AcikIE yardimci programi'
    path            = Join-Path $InstallDir 'AcikIE.Host.exe'
    type            = 'stdio'
    allowed_origins = @("chrome-extension://$ExtensionId/")
}
$manifestPath = Join-Path $InstallDir "$HostName.json"
# Chrome, BOM içeren JSON'u okuyamaz; PowerShell 5.1'in Set-Content'i BOM ekler.
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))

foreach ($key in $RegistryKeys) {
    New-Item -Path $key -Force | Out-Null
    Set-Item -Path $key -Value $manifestPath
}

Write-Host ''
Write-Host 'Kurulum tamamlandı.' -ForegroundColor Green
Write-Host 'Son adım (her kullanıcı kendi Chrome''unda bir kez yapar):'
Write-Host '  1. chrome://extensions sayfasını açın, "Geliştirici modu"nu etkinleştirin.'
Write-Host '  2. "Paketlenmemiş öğe yükle" deyip şu klasörü seçin:'
Write-Host "     $InstallDir\extension" -ForegroundColor Cyan
