param([ValidateSet('Status','Enable','Restore')][string]$Action = 'Status')
# Explicit opt-in, machine-wide, undocumented developer setting observed in SGRender 1.1.0.2778.
# Run Enable/Restore only in an elevated PowerShell after reviewing ../../README.md.
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$stateRoot = Join-Path $projectRoot 'state\h5'
$backupFile = Join-Path $stateRoot 'h5-dev-registry-backup.json'
$subkey = 'SOFTWARE\SogouInput'
$valueName = 'H5DevEnable'
$machine = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry32)
try {
    $key = $machine.OpenSubKey($subkey, ($Action -ne 'Status'))
    if (-not $key) { throw 'Sogou registry key not found. No key was created.' }
    try {
        $exists = $key.GetValueNames() -contains $valueName
        $value = if ($exists) { $key.GetValue($valueName) } else { $null }
        if ($Action -eq 'Status') {
            [pscustomobject]@{ View='Registry32'; Path='HKLM\SOFTWARE\SogouInput'; Exists=$exists; Value=$value }
        } elseif ($Action -eq 'Enable') {
            New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
            if (Test-Path -LiteralPath $backupFile) { throw 'A backup already exists. Restore it before enabling again.' }
            $kind = if ($exists) { $key.GetValueKind($valueName).ToString() } else { 'DWord' }
            if ($exists -and $kind -ne 'DWord') { throw 'Unexpected registry value type; stopping without a change.' }
            @{ exists=$exists; value=$value; kind=$kind; view='Registry32'; subkey=$subkey; name=$valueName } | ConvertTo-Json | Set-Content -LiteralPath $backupFile -Encoding UTF8
            $key.SetValue($valueName, 1, [Microsoft.Win32.RegistryValueKind]::DWord)
            Write-Output 'Enabled machine-wide H5 developer mode. Only test skins you trust. Restore after development.'
        } else {
            if (-not (Test-Path -LiteralPath $backupFile)) { throw 'No saved value to restore.' }
            $backup = Get-Content -LiteralPath $backupFile -Raw | ConvertFrom-Json
            if ($backup.view -ne 'Registry32' -or $backup.subkey -ne $subkey -or $backup.name -ne $valueName) { throw 'Backup does not match the expected setting.' }
            if ($backup.exists) { $key.SetValue($valueName, [int]$backup.value, [Microsoft.Win32.RegistryValueKind]::DWord) }
            else { $key.DeleteValue($valueName, $false) }
            $archive = $backupFile + '.restored-' + (Get-Date -Format 'yyyyMMddHHmmss')
            Move-Item -LiteralPath $backupFile -Destination $archive
            Write-Output 'Restored the previous developer-mode registry value.'
        }
    } finally { $key.Dispose() }
} finally { $machine.Dispose() }
