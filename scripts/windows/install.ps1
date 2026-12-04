param([Parameter(Mandatory=$true)][string]$PackagePath,[switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$packagePath = (Resolve-Path -LiteralPath $PackagePath -ErrorAction Stop).Path
if (-not (Test-Path -LiteralPath $packagePath)) { throw 'Build the skin package first.' }
$association = (Get-ItemProperty 'Registry::HKEY_CLASSES_ROOT\.ssf' -ErrorAction Stop).'(default)'
$command = (Get-ItemProperty "Registry::HKEY_CLASSES_ROOT\$association\shell\open\command" -ErrorAction Stop).'(default)'
Write-Output "Package: $packagePath"
Write-Output "Registered handler: $command"
$machine = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry32)
try {
    $key = $machine.OpenSubKey('SOFTWARE\SogouInput')
    $dev = if ($key) { $key.GetValue('H5DevEnable', 0) } else { 0 }
    if ($key) { $key.Dispose() }
} finally { $machine.Dispose() }
if ($dev -eq 0) { Write-Warning 'Unsigned H5 may fail resource validation. H5DevEnable is off. This installer does not change it.' }
if (-not $CheckOnly) {
    Start-Process -FilePath $packagePath -WindowStyle Hidden
    Write-Output 'Opened the registered Sogou installer. This is not proof that HTML loaded; verify the animated status bar in an input field.'
}

