param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$packagePath = Join-Path (Split-Path $PSScriptRoot -Parent) 'dist\Anan-H5.ssf'
& (Join-Path $PSScriptRoot '..\..\..\scripts\windows\install.ps1') -PackagePath $packagePath -CheckOnly:$CheckOnly
