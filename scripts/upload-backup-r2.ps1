param([Parameter(Mandatory=$true)][string]$BackupDirectory)
$ErrorActionPreference = 'Stop'
$dir = (Resolve-Path -LiteralPath $BackupDirectory).Path
if (-not $dir.EndsWith('.complete') -or -not (Test-Path -LiteralPath (Join-Path $dir 'COMPLETE.json'))) { throw 'Only a completed encrypted backup can be uploaded.' }
foreach ($name in @('R2_ACCOUNT_ID','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY')) { if (-not [Environment]::GetEnvironmentVariable($name)) { throw "Missing $name" } }
if ($env:R2_BUCKET -notmatch '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$') { throw 'Invalid bucket name' }
if ($env:R2_ACCOUNT_ID -notmatch '^[a-f0-9]{32}$') { throw 'Invalid account ID' }
$rclone = if ($env:RCLONE_BIN) { $env:RCLONE_BIN } else { 'rclone' }
$env:RCLONE_CONFIG_BACKUP_TYPE = 's3'
$env:RCLONE_CONFIG_BACKUP_PROVIDER = 'Cloudflare'
$env:RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID = $env:R2_ACCESS_KEY_ID
$env:RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY = $env:R2_SECRET_ACCESS_KEY
$env:RCLONE_CONFIG_BACKUP_ENDPOINT = "https://$($env:R2_ACCOUNT_ID).r2.cloudflarestorage.com"
$env:RCLONE_CONFIG_BACKUP_REGION = 'auto'
$prefix = Split-Path -Leaf $dir
$remote = "backup:$($env:R2_BUCKET)/$prefix"
try {
  $existing = & $rclone lsf $remote --max-depth 1 2>$null
  if ($LASTEXITCODE -eq 0 -and $existing) { throw 'Destination already contains objects; refusing to overwrite a prior recovery point.' }
  & $rclone copy $dir $remote --no-traverse --checkers 4 --transfers 2 --retries 3 --low-level-retries 3 --log-level ERROR
  if ($LASTEXITCODE -ne 0) { throw 'R2 upload failed' }
  & $rclone check $dir $remote --one-way --download --log-level ERROR
  if ($LASTEXITCODE -ne 0) { throw 'R2 download verification failed' }
  Write-Output "PASS: encrypted backup uploaded and byte-verified in private R2 bucket: $prefix"
} finally {
  foreach ($name in @('RCLONE_CONFIG_BACKUP_TYPE','RCLONE_CONFIG_BACKUP_PROVIDER','RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID','RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY','RCLONE_CONFIG_BACKUP_ENDPOINT','RCLONE_CONFIG_BACKUP_REGION')) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
}
