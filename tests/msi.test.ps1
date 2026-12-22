# MSI yaşam döngüsü: betikle kurulmuş sürümün üzerine kurulum, program açıkken yükseltme, eski sürüme
# dönmeyi reddetme, kurulum sayfası, kaldırma. -Old ve -New: aynı ürünün iki sürümü.
param([Parameter(Mandatory)][string]$Old, [Parameter(Mandatory)][string]$New, [Parameter(Mandatory)][string]$Zip)
$ErrorActionPreference = 'Stop'
$dir = Join-Path ${env:ProgramFiles(x86)} 'AcikIE'
$exe = Join-Path $dir 'AcikIE.Host.exe'
$link = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\AcikIE.lnk'
$script:failed = 0

function Invoke-Msi([string[]]$Arguments) {
    (Start-Process msiexec.exe -ArgumentList ($Arguments + '/norestart', '/l*v', 'test-output\msi.log') -Wait -PassThru).ExitCode
}
function Step([string]$Name, [scriptblock]$Body) {
    try { $note = & $Body | Select-Object -Last 1; Write-Host "✓ $Name $note" }
    catch { $script:failed++; Write-Host "✗ $Name"; Write-Host "::error title=${Name}::$($_.Exception.Message)" }
}
function Assert($Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Get-Entry {
    Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq 'AcikIE' }
}
function Test-State([string]$Expect) {
    & "$PSScriptRoot\check-install.ps1" -Expect $Expect | Out-Null
    Assert ($LASTEXITCODE -in 0, $null) "check-install: $Expect sağlanmadı"
}
New-Item -ItemType Directory -Force test-output | Out-Null
$global:LASTEXITCODE = 0

Step 'Betikle kurulu sürümün üzerine MSI kurulur' {
    & "$Zip\scripts\install.ps1" -Source $Zip | Out-Null
    Set-Content -Path "$dir\extension\viewer.js" -Value 'eski'
    $code = Invoke-Msi '/i', $Old, '/qn'
    Assert ($code -eq 0) "msiexec $code"
    Test-State installed
    Assert ((Get-Item "$dir\extension\viewer.js").Length -gt 1000) 'Eski dosyanın üzerine yazılmadı'
}
Step 'Program ekle/kaldır kaydı ve Başlat menüsü' {
    $entry = @(Get-Entry)
    Assert ($entry.Count -eq 1 -and $entry[0].DisplayVersion -eq '1.0.0') "Kayıt: $($entry | ConvertTo-Json -Compress)"
    Assert (Test-Path $link) 'Kısayol yok'
}
Step 'Program çalışırken yükseltilir' {
    $info = New-Object Diagnostics.ProcessStartInfo $exe, 'chrome-extension://kijkombhnnemopihfahiijcmijlngpbk/'
    $info.UseShellExecute = $false; $info.RedirectStandardInput = $true; $info.RedirectStandardOutput = $true
    $running = [Diagnostics.Process]::Start($info)
    Start-Sleep 3
    Assert (-not $running.HasExited) 'Program açık kalmadı'
    $code = Invoke-Msi '/i', $New, '/qn'
    if (-not $running.HasExited) { $running.Kill() }
    Assert ($code -in 0, 3010) "msiexec $code"
    Test-State installed
    $entry = @(Get-Entry)
    Assert ($entry.Count -eq 1 -and $entry[0].DisplayVersion -eq '1.0.1') 'Eski kayıt duruyor'
    $version = (Get-Item $exe).VersionInfo.ProductVersion
    Assert ($code -eq 3010 -or $version -like '1.0.1*') "exe sürümü $version"
    "çıkış kodu $code, exe $version"
}
Step 'Eski sürüm yenisinin üzerine kurulmaz' {
    $code = Invoke-Msi '/i', $Old, '/qn'
    Assert ($code -ne 0) 'Eski sürüm kuruldu'
    Assert (@(Get-Entry)[0].DisplayVersion -eq '1.0.1') 'Sürüm değişti'
}
Step 'Kaldırınca iz kalmaz' {
    $code = Invoke-Msi '/x', $New, '/qn'
    Assert ($code -eq 0) "msiexec $code"
    Test-State removed
    Assert (-not (Test-Path $link)) 'Kısayol duruyor'
    Assert (-not (Get-Entry)) 'Program ekle/kaldır kaydı duruyor'
}
Step 'Pencereli kurulum son adım sayfasını açar' {
    # Test makinesinde Edge'in ilk kullanım ekranı sayfanın önünü kapatıyor.
    $policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
    New-Item -Path $policy -Force | Out-Null
    Set-ItemProperty -Path $policy -Name HideFirstRunExperience -Value 1 -Type DWord
    Get-Process msedge -ErrorAction SilentlyContinue | Stop-Process -Force
    $code = Invoke-Msi '/i', $Old, '/qr'
    Assert ($code -eq 0) "msiexec $code"
    $title = $null
    for ($i = 0; $i -lt 40 -and -not $title; $i++) {
        Start-Sleep 1
        $title = Get-Process | Where-Object { $_.MainWindowTitle -like '*AcikIE: son ad*' } | Select-Object -First 1 -ExpandProperty MainWindowTitle
    }
    & "$PSScriptRoot\probe.ps1" -Action shot -Path "$PWD\test-output\kurulum.png" | Out-Null
    Assert $title 'Sayfa açılmadı'
    $title
}
Step 'Son kaldırma' {
    $code = Invoke-Msi '/x', $Old, '/qn'
    Assert ($code -eq 0) "msiexec $code"
    Test-State removed
}
if ($script:failed) { Get-Content test-output\msi.log -Tail 60; exit 1 }
exit 0
