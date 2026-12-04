param([Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Session)
# Bounded elevated test session: restore even if the caller disappears.
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$stateRoot = Join-Path $projectRoot 'state\h5'
New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
$statePath = Join-Path $stateRoot "session-$Session.json"
$stopPath = Join-Path $stateRoot "session-$Session.stop"
$enabled = $false
try {
    & (Join-Path $PSScriptRoot 'dev-mode.ps1') -Action Enable
    $enabled = $true
    @{state='enabled'; time=(Get-Date).ToString('o'); deadlineSeconds=300} | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
    $deadline = (Get-Date).AddSeconds(300)
    while ((Get-Date) -lt $deadline -and -not (Test-Path -LiteralPath $stopPath)) { Start-Sleep -Seconds 1 }
} catch {
    @{state='error'; message=$_.Exception.Message} | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
    throw
} finally {
    if ($enabled) {
        & (Join-Path $PSScriptRoot 'dev-mode.ps1') -Action Restore
        @{state='restored'; time=(Get-Date).ToString('o')} | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
    }
}
