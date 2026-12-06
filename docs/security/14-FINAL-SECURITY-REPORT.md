# Consolidated security report — updated 6 December 2026

## Verdict

**Heavy-promotion readiness remains conditional.** The deployed fixes are not evidence that every release gate passed. Outstanding gates include actual declined/delayed sandbox journeys and download expiry, deployed ordinary-user authorization, trusted gateway address verification, isolated capacity tests, backup restoration, alert delivery and final desktop/voice journeys. Retention remains disabled at the owner's request.

### Follow-up verification, 6 December

- Cloudflare R2 activation was completed by the owner. Created `mrugo-private-backups` in Western Europe, Standard class; bucket page showed Public Access Disabled and size 0 B. Created bucket-scoped Object Read & Write account token `mrugo-backup-upload` after owner authorization. The owner confirmed saving its one-time keys in a password manager. No backup has been uploaded.

- **Credential handling correction:** the browser accessibility response exposed the new R2 token values in this agent transcript. Treat this token as disclosed. Revoke it in Cloudflare R2 API Tokens and create a replacement with the same bucket-only Object Read & Write scope, completing credential entry and storage yourself. A temporary copy at `%TEMP%\\mrugo-r2-test.env.txt` also requires deletion; automatic approval review blocked my deletion attempt. Do not use the original token for production backups. The synthetic R2 upload command was also blocked by automatic approval review, so remote upload remains untested.

- Chose private Cloudflare R2 as the off-device destination. Added `scripts/upload-backup-r2.ps1`, restricted to completed encrypted directories, with downloaded byte verification through rclone. Installed rclone 1.76.0 through winget. Bucket creation and scoped token creation were verified in the dashboard. Live upload, schedule and recovery drill remain unverified.

- Owner selected owner-managed backups. Added `scripts/encrypted-backup.mjs` with streamed age encryption, encrypted Storage manifest, explicit project/TLS checks, and incomplete-run marking. Installed age 1.4.0 using verified winget package. Synthetic PostgreSQL archive encryption/decryption preserved its SHA-256. Syntax and missing-configuration fail-closed checks passed. Full exporter integration, production export, private off-device destination, credentials, compatible PostgreSQL client, scheduling, monitoring and recovery-key custody remain outstanding; no production backup or schedule was created. See the expanded owner guide. No paid service was purchased.

- Signed-in Chrome dashboard inspection confirmed the production project is Healthy, latest migration is `atomic_security_operations`, and **Free Plan does not include project backups**. No scheduled backup was available. Recovery readiness remains blocked until an owner-approved backup system exists; no upgrade was purchased or customer export made.
- Supabase organization usage (9 November–9 December cycle): database 0.029/0.5 GB, egress 0.05/5 GB, Edge invocations 2,687/500,000, MAU 3/50,000; dashboard reported no quota exceeded. This is a usage snapshot, not a traffic-capacity guarantee. Other provider budgets and alert delivery remain unverified.
- `node tests/security-recovery-load.mjs` passed against a disposable PostgreSQL container with network `none` and no published ports. 120 claims at 12 workers admitted exactly 5 and denied 115 without errors; 24 settlement calls produced one receipt. Synthetic pg_dump/pg_restore preserved the paid order/receipt, anonymous settlement denial, tested RLS flag, disabled retention and idempotent replay. Elapsed claim time 19,171 ms, p95 3,044 ms includes Docker/psql startup overhead and is not HTTP latency. This minimal-schema drill does not establish full Supabase/Auth/Storage or production recovery.

- Docker engine independently responded with version 29.8.1; no reinstall or configuration change was made.
- `node --test tests/*.test.mjs`: **28 passed, zero failures**. Added tests confirm failed/abandoned/pending/processing/ongoing provider responses create no receipt or notification, later success settles once, and unpaid orders/wrong bearer tokens cannot download. These are isolated mocked-provider tests, not additional actual Paystack transactions or storage expiry tests.
- The in-app browser reported `Local browser access is unavailable for this chat`; desktop and signed-in dashboard checks could not resume. No personal browser was opened.
- Production build passed with `VITE_PUBLIC_SITE_URL=https://mrugo.dev` (bundle-size advisory remains). The download regression also confirms a paid order with the correct token requests a 60-second signed URL; actual storage enforcement after expiration remains unverified. Payment tests were rerun successfully after adding that assertion. No application source or production configuration changed in this follow-up.

**Security code deployed; administrator immutable-ID mode is active.** On 5 December the owner corrected Gmail SMTP and a controlled live `/admin` request advanced to code entry. On 6 December the owner reported sign-in; production Auth showed one confirmed `bluezotech@gmail.com` account with a same-day sign-in, and a fresh in-app browser tab opened the authenticated CMS. That account's Auth UUID was added as the only administrator ID. Approved-ID and same-email/unapproved-ID database tests passed both before and after enabling UUID mode. No live payment was initiated.

## Deployed release

- Cloudflare Pages project `mrugo` deployment `60ca4b33-d552-4eee-9065-defdc1db080f` serves `mrugo.dev`. The reviewed build used `VITE_PUBLIC_SITE_URL=https://mrugo.dev` and uploaded 64 assets. This Pages project has no Git auto-deployment. The previous `596c3087` release blocked the CMS's same-origin iframe preview with `frame-ancestors 'none'` and `X-Frame-Options: DENY`; the new release uses `'self'` and `SAMEORIGIN`. Live HEAD confirmed both new values. The in-app browser's mobile width hides the desktop preview, so a visual desktop preview retest remains open.
- Production migrations `admin_identity_preparation` (`20261205025055`) and `atomic_security_operations` (`20261205025222`) were applied in order. All 18 `public.portfolio_*` tables have RLS. Admin UUID mode is now `true` with exactly one approved ID belonging to the confirmed `bluezotech@gmail.com` account; retention categories remain disabled; policies no longer reference the retired admin email.
- Five Edge Functions are ACTIVE: `payments` v28, `submit-inquiry` v19, `daily-visitors` v4, `bluezo-chat` v11, `bluezo-transcribe` v8. Payment/inquiry JWT gateway verification is off by design with application validation; chat/transcription verification is on.
- Paystack live and test callbacks are `https://mrugo.dev/payment/return`. Both webhooks point to production Supabase. The test webhook was redirected to an isolated tunnel during testing and restored afterward. Apple Pay uses `mrugo.dev`; the live association file matches the repository SHA256 `22E4F667B9F576E7A997C9D10FAB700563579969E2295344F35722E6F3A3ECE7`.

## Verification

| Area | Result |
|---|---|
| Atomic limits | PostgreSQL claim RPC admitted 5 of 24 concurrent inquiry attempts. Full local Supabase separate-JWT authorization checks passed 34 cases. |
| Payment integrity | Row-locked RPC produced one paid transition and one receipt under 16 local concurrent calls. A real **test-mode** Paystack hosted checkout for synthetic ₦500 succeeded; signed webhook returned 200 through isolated HTTPS tunnel. Twelve concurrent signed replays and twelve status calls left one receipt. Amount/email tampering returned 400; cross-order access was denied. A second sandbox checkout was abandoned without a receipt. No real money moved. |
| Deployed browser | `/`, `/admin`, `/payment/return`, robots, sitemap, and Apple Pay association returned 200 with CSP, HSTS, same-origin frame protection and nosniff headers. Bluezo Support answered a synthetic text question. After SMTP correction, the live OTP request reached code entry; a fresh browser tab then opened the authenticated CMS after the owner's sign-in. A local sandbox payment return displayed confirmed status. |
| Build and scans | 26 isolated Node tests, production build, Deno frozen type checks and `deno audit` passed; `npm audit` found zero vulnerabilities. Semgrep community scan found zero issues. Scans do not prove absence of vulnerabilities. |
| Production rejection checks, 6 December | An unsigned payment webhook returned 401. A synthetic oversized inquiry returned 413. HEAD requests to `/`, `/admin` and `/payment/return` returned 200 with `SAMEORIGIN`, `frame-ancestors 'self'` and HSTS. |
| Docker | Engine 29.8.1 supported only the isolated local Supabase stack. Production text and voice code use hosted Supabase chat, so Docker Desktop need not remain open for the deployed website. A live microphone-to-response check remains open. |

The build contained no long live/test payment or Supabase secret values. The rotated Paystack **test** key was held in a temporary ignored file and removed after testing. An earlier prior test key was exposed in a local collector URL, then rotated. An unsaved Notepad tab from the handoff may still contain the rotated test key; the owner should discard that tab and rotate the test key again if it remains accessible. No live key was accessed.

## Remaining risks and owner actions

1. **Completed administrator cutover:** one confirmed account's UUID was added and UUID mode enabled with a guarded update. Post-cutover `portfolio_is_admin()` returned true for the approved ID and false for a different ID presenting the same email. A fresh browser tab opened the signed-in CMS. A production ordinary-user JWT and visual desktop iframe preview were not independently exercised after this cutover.
3. **Recommended:** approve and schedule retention periods for inquiries, chat and attempt logs; assess Cloudflare mail DNS, origin TLS and gateway rate controls; observe forwarded-address behavior. CSP still permits inline styles and broad HTTPS connection/image destinations for dynamic content. Daily reports retain uncertain delivery claims to prevent automatic duplicate Telegram sends.
4. **Open promotion gates:** live microphone test, broader deployed CSP journeys, declined/delayed Paystack test journeys, download expiry, scoped penetration testing, capacity and quota review, monitoring delivery, and backup restore drill. No live Paystack charge is needed. These are not passed or waived.

Supabase's advisor reports leaked-password protection disabled, potentially plan dependent; the CMS uses email OTP. It also flags authenticated EXECUTE on `portfolio_is_admin()`, an intentional boolean SECURITY DEFINER helper for RLS. Anon EXECUTE is revoked and the function does not return private rows.

See [OWNER-SETUP-GUIDE.md](OWNER-SETUP-GUIDE.md) for exact steps and [03-VULNERABILITY-REGISTER.md](03-VULNERABILITY-REGISTER.md) for finding-level status. Production changes were made under the owner's conditional approval after the sandbox gate passed. No production customer data was exported.
