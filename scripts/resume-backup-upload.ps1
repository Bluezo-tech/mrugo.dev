param([switch]$ValidateOnly)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$root = Join-Path $env:LOCALAPPDATA 'mrugo-backup-staging'
if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw 'Encrypted backup staging folder is missing' }
$complete = @(Get-ChildItem -LiteralPath $root -Directory -Filter '*.complete')
if ($complete.Count -ne 1) { throw 'Expected exactly one completed encrypted backup; choose manually if more exist' }
$backup = $complete[0].FullName
foreach ($name in @('COMPLETE.json','database.dump.age','manifest.json.age')) {
  if (-not (Test-Path -LiteralPath (Join-Path $backup $name) -PathType Leaf)) { throw "Completed backup is missing $name" }
}
if (-not (Get-Command rclone -ErrorAction SilentlyContinue)) { throw 'rclone is not installed' }
if ($ValidateOnly) { Write-Output 'PASS: one completed encrypted backup is ready for R2 upload; no network or credential use.'; exit 0 }

function Read-Private([string]$prompt) {
  $secure = Read-Host -Prompt $prompt -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

Write-Output 'Resuming the completed encrypted backup. This does not export production data again.'
$access = Read-Private 'Replacement R2 Access Key ID'
$secret = Read-Private 'Replacement R2 Secret Access Key'
if (-not $access -or -not $secret) { throw 'Missing R2 credential' }
try {
  $env:R2_ACCOUNT_ID = '47b74c176c9e4b1d9eba034b01444015'
  $env:R2_BUCKET = 'mrugo-private-backups'
  $env:R2_ACCESS_KEY_ID = $access
  $env:R2_SECRET_ACCESS_KEY = $secret
  & (Join-Path $PSScriptRoot 'upload-backup-r2.ps1') -BackupDirectory $backup
} finally {
  foreach ($name in @('R2_ACCOUNT_ID','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY')) {
    Remove-Item "Env:$name" -ErrorAction SilentlyContinue
  }
  $access = $null; $secret = $null
}
