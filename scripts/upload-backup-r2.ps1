param([Parameter(Mandatory=$true)][string]$BackupDirectory)
$ErrorActionPreference = 'Stop'
$dir = (Resolve-Path -LiteralPath $BackupDirectory).Path
if (-not $dir.EndsWith('.complete') -or -not (Test-Path -LiteralPath (Join-Path $dir 'COMPLETE.json'))) { throw 'Only a completed encrypted backup can be uploaded.' }
foreach ($name in @('R2_ACCOUNT_ID','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY')) { if (-not [Environment]::GetEnvironmentVariable($name)) { throw "Missing $name" } }
if ($env:R2_BUCKET -notmatch '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$') { throw 'Invalid bucket name' }
if ($env:R2_ACCOUNT_ID -notmatch '^[a-f0-9]{32}$') { throw 'Invalid account ID' }
$files = @(Get-ChildItem -LiteralPath $dir -File)
if (-not (Test-Path -LiteralPath (Join-Path $dir 'database.dump.age')) -or
    -not (Test-Path -LiteralPath (Join-Path $dir 'manifest.json.age')) -or
    @($files | Where-Object { $_.Name -ne 'COMPLETE.json' -and $_.Extension -ne '.age' }).Count -ne 0) {
  throw 'Completed backup is missing encrypted components or contains unexpected plaintext files'
}
$rclone = if ($env:RCLONE_BIN) { $env:RCLONE_BIN } else { 'rclone' }
function Invoke-Rclone([string[]]$arguments) {
  # Windows PowerShell 5.1 can turn a routine native stderr notice into a
  # terminating error under Stop. Capture output and report only safe status.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & $rclone @arguments 2>$null | Out-String
    return [pscustomobject]@{ Code = $LASTEXITCODE; Output = $output }
  } finally { $ErrorActionPreference = $previous }
}
$env:RCLONE_CONFIG_BACKUP_TYPE = 's3'
$env:RCLONE_CONFIG_BACKUP_PROVIDER = 'Cloudflare'
$env:RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID = $env:R2_ACCESS_KEY_ID
$env:RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY = $env:R2_SECRET_ACCESS_KEY
$env:RCLONE_CONFIG_BACKUP_ENDPOINT = "https://$($env:R2_ACCOUNT_ID).r2.cloudflarestorage.com"
$env:RCLONE_CONFIG_BACKUP_REGION = 'auto'
$prefix = Split-Path -Leaf $dir
$remote = "backup:$($env:R2_BUCKET)/$prefix"
try {
  $existing = Invoke-Rclone -arguments @('lsf', $remote, '--max-depth', '1', '--log-level', 'ERROR')
  if ($existing.Code -ne 0) { throw 'Could not inspect private R2 destination; no upload attempted' }
  if ($existing.Output.Trim()) { throw 'Destination already contains objects; refusing to overwrite a prior recovery point.' }
  $copy = Invoke-Rclone -arguments @('copy', $dir, $remote, '--no-traverse', '--checkers', '4', '--transfers', '2', '--retries', '3', '--low-level-retries', '3', '--log-level', 'ERROR')
  if ($copy.Code -ne 0) { throw 'R2 upload failed' }
  $check = Invoke-Rclone -arguments @('check', $dir, $remote, '--one-way', '--download', '--log-level', 'ERROR')
  if ($check.Code -ne 0) { throw 'R2 download verification failed' }
  Write-Output "PASS: encrypted backup uploaded and byte-verified in private R2 bucket: $prefix"
} finally {
  foreach ($name in @('RCLONE_CONFIG_BACKUP_TYPE','RCLONE_CONFIG_BACKUP_PROVIDER','RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID','RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY','RCLONE_CONFIG_BACKUP_ENDPOINT','RCLONE_CONFIG_BACKUP_REGION')) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
}
