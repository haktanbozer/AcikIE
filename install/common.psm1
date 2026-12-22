$ExtensionId = 'kijkombhnnemopihfahiijcmijlngpbk'
$ProgramFiles32 = if (${env:ProgramFiles(x86)}) { ${env:ProgramFiles(x86)} } else { $env:ProgramFiles }
$InstallDir = Join-Path $ProgramFiles32 'AcikIE'
# Kayıt adı -> program. 64 bit sürüm yalnızca 64 bit ActiveX isteyen sitelerde kullanılır.
$Hosts = [ordered]@{ 'com.acikie.host' = 'AcikIE.Host.exe'; 'com.acikie.host64' = 'AcikIE.Host64.exe' }
$RegistryRoots = @(
    'HKLM:\SOFTWARE\Google\Chrome\NativeMessagingHosts'
    'HKLM:\SOFTWARE\Microsoft\Edge\NativeMessagingHosts'
)

function Assert-Administrator {
    $principal = New-Object Security.Principal.WindowsPrincipal ([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Yönetici izni gerekiyor. install.cmd / uninstall.cmd dosyasını kullanın.'
    }
}

function Stop-AcikIEHost {
    $paths = $Hosts.Values | ForEach-Object { Join-Path $InstallDir $_ }
    $running = @(Get-Process -Name 'AcikIE.Host', 'AcikIE.Host64' -ErrorAction SilentlyContinue | Where-Object { $paths -contains $_.Path })
    if ($running.Count -gt 0) {
        $running | Stop-Process -Force
        $running | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue
    }
}

function Remove-AcikIEFiles {
    # Yalnızca kendi kurduğumuz klasör; içinde programımız yoksa dokunma.
    if (-not (Test-Path -LiteralPath $InstallDir)) { return }
    if (-not (Test-Path -LiteralPath (Join-Path $InstallDir 'AcikIE.Host.exe'))) {
        throw "$InstallDir klasörü var ama AcikIE'ye ait görünmüyor. Klasörü kontrol edin."
    }
    # exe en son silinir: yarıda kalan bir kaldırma yeniden denenebilsin.
    Get-ChildItem -LiteralPath $InstallDir -Force | Where-Object { $_.Name -ne 'AcikIE.Host.exe' } | Remove-Item -Recurse -Force
    Remove-Item -LiteralPath $InstallDir -Recurse -Force
}

Export-ModuleMember -Function * -Variable Hosts, ExtensionId, InstallDir, RegistryRoots
