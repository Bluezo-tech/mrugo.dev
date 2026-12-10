param([switch]$ValidateOnly)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$project = 'dahzqrnoypdadspgarjb'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$key = Join-Path $env:USERPROFILE 'Documents\mrugo-backup-recovery\recovery-key.txt'
$dump = Join-Path $env:LOCALAPPDATA 'mrugo-tools\postgresql-17.12\pgsql\bin\pg_dump.exe'
$psql = Join-Path $env:LOCALAPPDATA 'mrugo-tools\postgresql-17.12\pgsql\bin\psql.exe'
$ca = Join-Path $env:LOCALAPPDATA 'mrugo-tools\certs\supabase-prod-ca-2021.crt'
$root = Join-Path $env:LOCALAPPDATA 'mrugo-backup-staging'
foreach ($path in @($key, $dump, $psql, $ca)) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing backup prerequisite: $path" }
}
if ((Get-FileHash -LiteralPath $ca -Algorithm SHA256).Hash -ne '700723581420DD1AC98FD7E9AC529F0EF210EADCAF87FC868A3AD7D114C2F3B7') {
  throw 'Supabase CA certificate checksum mismatch'
}
foreach ($name in @('node','age','age-keygen','rclone')) {
  if (-not (Get-Command $name -ErrorAction SilentlyContinue)) { throw "Missing backup tool: $name" }
}
$version = (& $dump --version)
if ($LASTEXITCODE -ne 0 -or $version -notmatch 'PostgreSQL\) 17\.') { throw 'PostgreSQL 17 pg_dump is required' }
$recipient = (& age-keygen -y $key).Trim()
if ($LASTEXITCODE -ne 0 -or $recipient -notmatch '^age1[0-9a-z]+$') { throw 'Invalid age recipient' }
New-Item -ItemType Directory -Path $root -Force | Out-Null
$account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls $root /grant:r "${account}:(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not grant the current account staging-folder access' }
& icacls $root /inheritance:r | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not remove inherited staging-folder access' }
$access = @((Get-Acl -LiteralPath $root).Access | Where-Object { $_.IdentityReference.Value -ne $account })
if ($access.Count -ne 0) { throw 'Staging folder has unexpected access entries' }
if ($ValidateOnly) { Write-Output 'PASS: backup tools and recovery recipient are ready; no production data accessed.'; exit 0 }

function Read-Private([string]$prompt) {
  $secure = Read-Host -Prompt $prompt -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

Write-Output 'Using the confirmed mrugo production Session pooler. Secret input is masked and is not written to a file.'
$hostName = 'aws-0-eu-west-1.pooler.supabase.com'
$port = '5432'
$database = 'postgres'
$user = "postgres.$project"
$dbPassword = Read-Private 'Existing database password'
try {
  $env:PGHOST = $hostName
  $env:PGPORT = $port
  $env:PGDATABASE = $database
  $env:PGUSER = $user
  $env:PGPASSWORD = $dbPassword
  $env:PGSSLMODE = 'verify-full'
  $env:PGSSLROOTCERT = $ca
  $env:PGCONNECT_TIMEOUT = '10'
  # Windows PowerShell 5.1 turns native stderr into a terminating error under
  # Stop. Capture it privately and print only a classified, redacted outcome.
  $previousErrorAction = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $probe = & $psql --no-psqlrc --no-password --tuples-only --no-align --command 'select 1' 2>&1 | Out-String
    $probeExit = $LASTEXITCODE
  } finally { $ErrorActionPreference = $previousErrorAction }
  if ($probeExit -ne 0) {
    if ($probe -match 'password authentication failed') { throw 'Database password rejected; no export attempted' }
    if ($probe -match 'certificate|SSL error') { throw 'Database TLS validation failed; no export attempted' }
    throw 'Database connection check failed; no export attempted'
  }
  if ($probe.Trim() -ne '1') { throw 'Database connection returned an unexpected result; no export attempted' }
} finally {
  foreach ($name in @('PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSSLMODE','PGSSLROOTCERT','PGCONNECT_TIMEOUT')) {
    Remove-Item "Env:$name" -ErrorAction SilentlyContinue
  }
}
Write-Output 'PASS: database credentials and TLS hostname verified.'
$storageKey = Read-Private 'Supabase sb_secret backup key (not legacy service_role)'
$r2Access = Read-Private 'Replacement R2 Access Key ID'
$r2Secret = Read-Private 'Replacement R2 Secret Access Key'
if (-not $dbPassword -or $storageKey -notmatch '^sb_secret_' -or -not $r2Access -or -not $r2Secret) {
  throw 'One or more backup credentials are missing or have an unexpected format'
}

$names = @('BACKUP_ROOT','BACKUP_AGE_RECIPIENT','SUPABASE_BACKUP_URL','SUPABASE_BACKUP_KEY',
  'BACKUP_CONFIRMED_PROJECT','PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD',
  'PGSSLMODE','PGSSLROOTCERT','PG_DUMP_BIN','R2_ACCOUNT_ID','R2_BUCKET',
  'R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY')
try {
  $env:BACKUP_ROOT = $root
  $env:BACKUP_AGE_RECIPIENT = $recipient
  $env:SUPABASE_BACKUP_URL = "https://$project.supabase.co"
  $env:SUPABASE_BACKUP_KEY = $storageKey
  $env:BACKUP_CONFIRMED_PROJECT = $project
  $env:PGHOST = $hostName
  $env:PGPORT = $port
  $env:PGDATABASE = $database
  $env:PGUSER = $user
  $env:PGPASSWORD = $dbPassword
  $env:PGSSLMODE = 'verify-full'
  $env:PGSSLROOTCERT = $ca
  $env:PG_DUMP_BIN = $dump
  $env:R2_ACCOUNT_ID = '47b74c176c9e4b1d9eba034b01444015'
  $env:R2_BUCKET = 'mrugo-private-backups'
  $env:R2_ACCESS_KEY_ID = $r2Access
  $env:R2_SECRET_ACCESS_KEY = $r2Secret
  $before = @(Get-ChildItem -LiteralPath $root -Directory -Filter '*.complete' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
  Push-Location $repo
  try {
    & node (Join-Path $PSScriptRoot 'encrypted-backup.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Encrypted export did not complete; no upload attempted' }
    $new = @(Get-ChildItem -LiteralPath $root -Directory -Filter '*.complete' | ForEach-Object { $_.FullName } | Where-Object { $_ -notin $before })
    if ($new.Count -ne 1) { throw 'Could not identify exactly one new completed backup' }
    & (Join-Path $PSScriptRoot 'upload-backup-r2.ps1') -BackupDirectory $new[0]
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw 'R2 upload verification failed' }
    Write-Output 'PASS: encrypted production export and verified R2 copy. Isolated restore and scheduling remain.'
  } finally { Pop-Location }
} finally {
  foreach ($name in $names) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
  $dbPassword = $null; $storageKey = $null; $r2Access = $null; $r2Secret = $null
}
