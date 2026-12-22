# Kurulumun veya kaldırmanın bilgisayar geneli kayıtlarını denetler.
param([Parameter(Mandatory)][ValidateSet('installed','removed')][string]$Expect)
$ErrorActionPreference = 'Stop'
$dir = Join-Path ${env:ProgramFiles(x86)} 'AcikIE'
$keys = 'Google\Chrome', 'Microsoft\Edge' | ForEach-Object { "HKLM:\SOFTWARE\$_\NativeMessagingHosts\com.acikie.host"; "HKLM:\SOFTWARE\$_\NativeMessagingHosts\com.acikie.host64" }
$bad = @()
if ($Expect -eq 'installed') {
    foreach ($key in $keys) {
        $file = (Get-Item $key).GetValue('')
        $json = Get-Content -Raw -LiteralPath $file | ConvertFrom-Json
        # MSI'daki yol bildirim dosyasına göredir; betikle kurulumda tam yoldur.
        $target = if ([IO.Path]::IsPathRooted($json.path)) { $json.path } else { Join-Path (Split-Path $file) $json.path }
        if (-not (Test-Path -LiteralPath $target)) { $bad += "exe yok: $($json.path)" }
        if ([IO.File]::ReadAllBytes($file)[0] -ne 0x7B) { $bad += "JSON BOM ile başlıyor: $file" }
    }
    # Normal kullanıcılar okuyabilmeli ama değiştirememeli.
    $write = (Get-Acl $dir).GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]) | Where-Object {
        $_.IdentityReference.Value -eq 'S-1-5-32-545' -and
        ($_.FileSystemRights -band [Security.AccessControl.FileSystemRights]::WriteData) -and $_.AccessControlType -eq 'Allow' }
    if ($write) { $bad += 'Users grubu kurulum klasörüne yazabiliyor' }
} else {
    if (Test-Path -LiteralPath $dir) { $bad += "Klasör duruyor: $dir; içinde: " + ((Get-ChildItem -LiteralPath $dir -Recurse -Force | ForEach-Object { $_.FullName.Substring($dir.Length) }) -join ", ") }
    foreach ($key in $keys) { if (Test-Path $key) { $bad += "Kayıt duruyor: $key" } }
}
$bad | ForEach-Object { Write-Host "::error title=Kurulum denetimi::$_" }
if ($bad) { exit 1 }
Write-Host "Tamam: $Expect"
