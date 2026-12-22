$HostName = 'com.acikie.host'
$ExtensionId = 'kijkombhnnemopihfahiijcmijlngpbk'
$ProgramFiles32 = if (${env:ProgramFiles(x86)}) { ${env:ProgramFiles(x86)} } else { $env:ProgramFiles }
$InstallDir = Join-Path $ProgramFiles32 'AcikIE'
$RegistryKeys = @(
    "HKLM:\SOFTWARE\Google\Chrome\NativeMessagingHosts\$HostName"
    "HKLM:\SOFTWARE\Microsoft\Edge\NativeMessagingHosts\$HostName"
)

function Assert-Administrator {
    $principal = New-Object Security.Principal.WindowsPrincipal ([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Yönetici izni gerekiyor. install.cmd / uninstall.cmd dosyasını kullanın.'
    }
}

function Stop-AcikIEHost {
    $exe = Join-Path $InstallDir 'AcikIE.Host.exe'
    $running = @(Get-Process -Name 'AcikIE.Host' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe })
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

Export-ModuleMember -Function * -Variable HostName, ExtensionId, InstallDir, RegistryKeys
