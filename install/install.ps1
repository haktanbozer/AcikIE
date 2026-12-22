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
$exe64 = Join-Path $Source 'host\AcikIE.Host64.exe'
foreach ($path in $exe, $exe64, (Join-Path $extension 'manifest.json')) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Kurulum dosyası eksik: $path (zip'in tamamını çıkarın)" }
}

Stop-AcikIEHost
Remove-AcikIEFiles

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
Copy-Item -Path (Join-Path $Source 'host\*') -Destination $InstallDir -Recurse
Copy-Item -Path $extension -Destination (Join-Path $InstallDir 'extension') -Recurse
# İnternetten indirilen dosya işareti kalırsa Windows programı engelleyebilir.
Get-ChildItem -LiteralPath $InstallDir -Recurse -File | Unblock-File

foreach ($name in $Hosts.Keys) {
    $manifest = [ordered]@{
        name            = $name
        description     = 'AcikIE yardimci programi'
        path            = Join-Path $InstallDir $Hosts[$name]
        type            = 'stdio'
        allowed_origins = @("chrome-extension://$ExtensionId/")
    }
    $manifestPath = Join-Path $InstallDir "$name.json"
    # Chrome, BOM içeren JSON'u okuyamaz; PowerShell 5.1'in Set-Content'i BOM ekler.
    [IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
    foreach ($root in $RegistryRoots) {
        New-Item -Path "$root\$name" -Force | Out-Null
        Set-Item -Path "$root\$name" -Value $manifestPath
    }
}

Write-Host ''
Write-Host 'Kurulum tamamlandı.' -ForegroundColor Green
Write-Host 'Son adım (her kullanıcı kendi Chrome''unda bir kez yapar):'
Write-Host '  1. chrome://extensions sayfasını açın (Brave: brave://extensions), "Geliştirici modu"nu etkinleştirin.'
Write-Host '  2. "Paketlenmemiş öğe yükle" deyip şu klasörü seçin:'
Write-Host "     $InstallDir\extension" -ForegroundColor Cyan
Write-Host 'Güncelliyorsanız: aynı sayfada AcikIE''nin yenile simgesine basın.'
