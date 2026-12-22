#Requires -Version 5.1
<#
.SYNOPSIS
  AcikIE'yi bu bilgisayardan kaldırır. Kameraların kendi ActiveX eklentilerine dokunmaz.
#>
$ErrorActionPreference = 'Stop'
Import-Module "$PSScriptRoot\common.psm1" -Force
Assert-Administrator

Stop-AcikIEHost
foreach ($root in $RegistryRoots) {
    foreach ($name in $Hosts.Keys) {
        if (Test-Path -Path "$root\$name") { Remove-Item -Path "$root\$name" }
    }
}
Remove-AcikIEFiles

Write-Host 'AcikIE kaldırıldı.' -ForegroundColor Green
Write-Host 'Eklentiyi chrome://extensions sayfasından her kullanıcı kendisi kaldırmalıdır.'
