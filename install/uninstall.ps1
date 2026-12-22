#Requires -Version 5.1
<#
.SYNOPSIS
  AcikIE'yi bu bilgisayardan kaldırır. Kameraların kendi ActiveX eklentilerine dokunmaz.
#>
$ErrorActionPreference = 'Stop'
Import-Module "$PSScriptRoot\common.psm1" -Force
Assert-Administrator

Stop-AcikIEHost
foreach ($key in $RegistryKeys) {
    if (Test-Path -Path $key) { Remove-Item -Path $key }
}
Remove-AcikIEFiles

Write-Host 'AcikIE kaldırıldı.' -ForegroundColor Green
Write-Host 'Eklentiyi chrome://extensions sayfasından her kullanıcı kendisi kaldırmalıdır.'
