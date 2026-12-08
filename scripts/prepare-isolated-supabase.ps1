# The historical migrations share date-only version prefixes and are not in
# dependency order. Copy them into a disposable workdir with unique versions;
# never rename deployed migration files or point this workdir at production.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$target = Join-Path $env:TEMP 'portfolio-security-supabase-local'
$source = Join-Path $repo 'supabase'
$order = @(
  '20261106_portfolio_inbox',
  '20261106_admin_email_allowlist',
  '20261106_optimize_admin_policies',
  '20261106_limit_inbox_status_updates',
  '20261106_visual_editor',
  '20261106_video_edits',
  '20261106_content_blocks',
  '20261106_page_content',
  '20261106_payment_receipts',
  '20261106_portfolio_media',
  '20261106_products',
  '20261106_site_design',
  '20261106_submission_limits',
  '20261107_payment_orders',
  '20261107_payment_rate_limits',
  '20261107_portfolio_builtin_page_visibility',
  '20261107_portfolio_pages_and_social_cards',
  '20261107225517_receipt_details',
  '20261109_support_selected_usd',
  '20261109214942_short_payment_references',
  '20261119_product_file_upsert_grants',
  '20261129_bluezo_chat_history',
  '20261130_daily_visitor_reports',
  '20261203_admin_identity_preparation',
  '20261203_atomic_security_operations'
)
$actual = @(Get-ChildItem (Join-Path $source 'migrations') -Filter '*.sql' | ForEach-Object BaseName)
if (@(Compare-Object $order $actual).Count -ne 0) { throw 'Migration inventory changed; review dependency order before local setup.' }
New-Item -ItemType Directory -Force (Join-Path $target 'supabase/migrations') | Out-Null
Copy-Item (Join-Path $source 'config.toml') (Join-Path $target 'supabase/config.toml') -Force
$functionTarget = Join-Path $target 'supabase/functions'
New-Item -ItemType Directory -Force $functionTarget | Out-Null
Copy-Item (Join-Path $source 'functions/*') $functionTarget -Recurse -Force
for ($i = 0; $i -lt $order.Count; $i++) {
  $name = $order[$i]
  $version = '2026120301{0:D4}' -f $i
  Copy-Item (Join-Path $source "migrations/$name.sql") (Join-Path $target "supabase/migrations/${version}_${name}.sql") -Force
}
Write-Output $target
