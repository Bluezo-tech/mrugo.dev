# Owner setup guide — security release gates

Updated 3 December 2026. Use synthetic names and mailboxes only. Keep every secret in a service secret manager or a local file **outside Git**; send the auditor the resource location and access grant, never a secret value in chat. No live Paystack key or customer export is required. Do not deploy the repository changes until you approve the reviewed release.

## Completed local setup (no owner action)

Docker Desktop was reopened and `docker info` confirmed the engine. The local Supabase stack applied all 25 dependency-ordered migration copies and passed 34 real Auth, PostgREST, and Storage checks using disposable ordinary/admin accounts and an anonymous session. The UUID admin flag was tested locally and reverted. The stack was stopped after a final check found CLI-published test ports on all host interfaces. Before any future run, restrict inbound access to ports 54321–54324 using a local firewall rule or verify loopback-only bindings with `docker ps --filter name=supabase_ --format '{{.Names}} {{.Ports}}'`; stop immediately if exposure cannot be constrained. The source migrations were not renamed; `scripts/prepare-isolated-supabase.ps1` makes a disposable ordered copy because direct CLI replay fails on historical filenames. No hosted Supabase project or paid subscription is required for the completed tests.

## Mandatory release blockers

### 1. Enable Paystack **test mode** for the isolated runtime

The signed-in dashboard confirms test mode and an existing masked test secret. Its **test webhook currently points to the production Supabase payments function**. Redirect it to an isolated HTTPS test endpoint before any test checkout; otherwise the test webhook could mutate production payment data. No secret was copied. Do not paste the key into chat.

1. **Open:** [Paystack Dashboard](https://dashboard.paystack.com/) → select **Test Mode** → **Settings → API Keys & Webhooks**. [Paystack test mode](https://support.paystack.com/en/articles/2129922) uses no real money.
2. **Configure:** Use the **test secret key** as `PAYSTACK_SECRET_KEY` in the isolated Edge Function secret store. Change Paystack's **test webhook URL** from the production project to the isolated `payments/webhook` endpoint before checkout. If Paystack provides a webhook signing secret for that test URL, store it as `PAYSTACK_WEBHOOK_SECRET`; the handler also supports Paystack's legacy raw-body signature with the test secret. The URL must be HTTPS and publicly reachable for an actual Paystack webhook; a temporary tunnel to the local stack or a hosted test project works. Restore the existing test URL only after the isolated test is complete and its effect is reviewed.
3. **Credentials/storage:** Use [Supabase Dashboard → Edge Functions → Secrets](https://supabase.com/docs/guides/functions/secrets), or `supabase secrets set --env-file <ignored-test-file> --remote=<TEST_PROJECT_REF>` for a hosted test project. Use a local ignored file for local `functions serve`. Do not type keys into shell arguments, commit them, or paste them into chat. The browser does not need a Paystack secret key.
4. **Cost:** [Paystack test keys and test payment details](https://paystack.com/docs/payments/test-payments/) use no real charge or subscription upgrade. A free local tunnel may suffice; its availability and limits depend on the chosen provider. A hosted Supabase free-tier project is another option.
5. **Tests unlocked:** Hosted checkout with synthetic buyer data; success/decline/cancel; amount, currency and email mismatch; signed/forged/replayed webhook; concurrent settlement; cross-order status/download denial; return-page recovery and signed URL expiry.
6. **Verification:** Confirm orders/receipts only in the test database, the `test_mode` flag, one receipt per reference, and Paystack's test-mode webhook delivery record and HTTP response. Never use a live card or real financial transaction.

### 2. Confirm admin identities before switching to immutable IDs

Read-only production Auth shows both legacy allowlisted emails have confirmed accounts that have signed in. Confirm whether **both** are intended to remain administrators before any UUID is added or the mode flag changes. The UUIDs can be re-read through restricted Supabase access; they need not be copied into chat or Git.

1. **Open:** isolated Supabase Studio → **Authentication → Users**. For production later, open the production project's same page in read-only mode first.
2. **Record:** the UUID `id` of each legitimate administrator and the associated confirmed email. Verify both users can sign in and that an ordinary test user cannot. Keep UUIDs in the restricted release record; they are identifiers, not authentication secrets.
3. **Configure:** deploy `20261203_admin_identity_preparation.sql` before the updated frontend. It rewrites 31 admin policies to `portfolio_is_admin()` but defaults to the existing email allowlist. Insert the verified UUIDs into `portfolio_private.admin_user_ids`; test each account; only then set `portfolio_private.admin_auth_config.use_user_ids=true` in a reviewed transaction. Do this in the isolated runtime first. **Do not flip the flag merely because the migration exists.** Keep the login email allowlist in `src/pages/Admin.tsx` aligned with the intended admins.
4. **Credentials/storage:** Each test user signs in with their own OTP/session. The owner need not supply anyone's password. Store any administrative database credential in the Supabase dashboard/secret manager.
5. **Cost:** No upgrade required. Local Auth/Storage is the free alternative to an additional hosted project.
6. **Tests unlocked:** Same-email/different-ID denial, legitimate admin continuity, email-change/link behavior, and all admin RLS/Storage checks.
7. **Verification:** `portfolio_is_admin()` returns true for approved IDs and false for the ordinary user and an unapproved ID carrying an allowlisted email. Validate private data access with separate JWTs. Roll back the config flag to false if the legitimate admin loses access; do not change production without approval.

### 3. Approve and verify deployment settings

Read-only Cloudflare inspection found an active `mrugo.dev` Pages custom domain with SSL enabled, but **no Git connection**. The current Pages release is an uploaded deployment. Production promotion therefore requires an explicit upload of the reviewed `dist` build, with its commit/hash recorded; a Git push alone will not deploy it.

1. **Open:** Cloudflare Dashboard → **Workers & Pages → mrugo Pages project → Deployments/Settings**, **SSL/TLS**, **Security/WAF**, and **DNS**; Supabase Dashboard → **Edge Functions**, **Authentication → Providers/Security**, **Database/Backups**, and **Project Settings/Secrets**.
2. **Configure/review:** confirm Pages builds `dist` from the reviewed commit, `public/_headers` is included, HTTPS uses Full (strict) where supported, DNS points to the intended Pages project, WAF/rate controls protect direct public endpoints, backups and restore permissions are appropriate, and test/live secrets are separate. Confirm `verify_jwt` intentionally stays off only for public payment/inquiry webhooks and on for chat/transcription as appropriate. Review email confirmation, linked identities, token lifetime, and password sign-in.
3. **Credentials/storage:** Grant read-only dashboard access or provide sanitized settings exports. Do not export secret values. Any new secret stays in the respective dashboard secret store.
4. **Cost:** Basic checks and repository headers need no upgrade. Supabase [leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) is **Pro plan or above**; if password sign-in is disabled, it is not a release blocker. If password sign-in is used and Pro is unavailable, prefer passwordless login plus strong Auth settings rather than treating the paid feature as the only solution. Cloudflare feature availability varies by plan.
5. **Tests unlocked:** Live header/TLS/config verification after approved deployment, Auth setting review, and direct endpoint abuse checks in staging.
6. **Verification:** sample `HEAD`/GET on root and nested routes for CSP, HSTS, frame and permissions headers; inspect browser console for CSP violations; check Edge Function versions and secret names; run synthetic 413/429 and payment/inquiry smoke checks. Record date, environment and result. No deployment is authorized by this guide.

## Recommended improvements

## Newly observed mandatory sign-in gate

Supabase production Auth returned HTTP 500, `Error sending magic link email`, for the approved `bluezotech@gmail.com` account. Before deployment, open **Supabase Dashboard → Authentication → Logs** and find the corresponding OTP request, then inspect **Authentication → SMTP Settings** and the configured sender/provider status. Repair delivery in the dashboard and request a fresh one-time code from `https://mrugo.dev/admin`; verify that the code arrives in the approved inbox and that sign-in succeeds. Store any SMTP credential only in Supabase's secret settings; do not send it in chat or commit it. A working provider may be available on a free tier, but provider limits and any subscription cost depend on the chosen service. Local Mailpit is a free test alternative for application behavior, but cannot prove production email delivery. This gate also blocks the final production administrator session and UUID-mode verification.

The Supabase CLI Auth error logs identify the exact failure as Gmail SMTP **535 5.7.8, “Username and Password not accepted.”** Confirm the SMTP username is the intended Gmail account and enter a current Google app password in Supabase's SMTP settings; if Gmail app passwords are unavailable, configure a supported transactional SMTP provider. This is a credential change that the owner must perform in the dashboard. Then repeat the admin code request and confirm delivery. Do not reuse the failed credential or share the new one in chat.

The production voice assistant previously referenced an optional webhook that could rely on local Docker/n8n. The reviewed source now uses hosted Supabase `bluezo-chat` in production. After deployment, close Docker and verify both text chat and voice support with synthetic questions in a browser. No production Docker service should be required for these responses.

### 4. Review domain email and TLS policy

1. **Open:** Cloudflare Dashboard → **mrugo.dev → DNS → Records** and **SSL/TLS → Overview**. The current apex CNAME is proxied to `mrugo.pages.dev`; the custom domain is active with SSL enabled. Zone encryption mode is **Full**. There are no visible MX, SPF, DKIM, or DMARC records.
2. **Decide/configure:** confirm whether any `@mrugo.dev` address should receive or send mail. If none should send, publish a restrictive SPF record and DMARC policy after checking all authorized services; if mail is used, add the correct MX and provider DKIM records. Review whether Full (strict) is appropriate for every actual origin before changing TLS mode. Do not add speculative mail records or switch TLS blindly.
3. **Credentials/storage:** no secret is needed for read-only review; DNS/TLS changes require the existing Cloudflare admin session. Do not publish private mail credentials in DNS.
4. **Cost:** standard DNS records and basic TLS configuration are available on the current free Cloudflare plan; no upgrade was observed as necessary.
5. **Tests unlocked:** domain spoofing checks, inbound mail reachability if intended, and verified origin certificate enforcement.
6. **Verification:** query public TXT/MX records, send only controlled test mail if mail is intended, and confirm HTTPS routes remain healthy after any reviewed TLS change.

### 5. Choose and activate retention periods

1. **Open:** Supabase Dashboard → **SQL Editor** in the isolated project first; review the public privacy policy with the data owner.
2. **Configure:** `portfolio_retention_policy` contains disabled draft periods for inquiries, chat messages, and attempt logs. Set approved `keep_days`, then enable only approved categories. Schedule `portfolio_delete_expired_data()` through a restricted server job or Supabase Cron after a dry-run count and backup. For a verified individual deletion request, identify the exact inquiry UUID or chat session UUID, export only the records needed for the request log, and run a reviewed `DELETE ... WHERE id = '<confirmed-inquiry-uuid>'` on `portfolio_inquiries` or `DELETE ... WHERE session_id = '<confirmed-session-uuid>'` on `portfolio_chat_messages` in a transaction. Check affected-row counts before committing. Keep payment orders/receipts under the applicable accounting policy; the retention function does not touch them.
3. **Credentials/storage:** Use a service role in the scheduled server environment only. Never expose it to the browser or share customer rows.
4. **Cost:** SQL function and a local scheduler need no subscription; hosted Cron availability may vary by plan.
5. **Tests unlocked:** Retention expiry, manual data-request/deletion handling, backup/restore behavior.
6. **Verification:** compare counts before/after in an isolated database, confirm only enabled categories are removed, and record job logs. A manual restricted SQL run is a free alternative to scheduled Cron.

### 6. Verify notifications and proxy identity

1. **Open:** a controlled test inbox; Telegram bot/chat test destination; Supabase **Edge Function Logs** and gateway request logs.
2. **Configure:** send one synthetic inquiry and one scheduled report in isolation. For a report marked `delivery_unknown`, inspect Telegram before any manual resend; the function intentionally does not retry uncertain sends. Verify whether the Supabase gateway appends the real peer to `X-Forwarded-For`; record behavior for direct calls with forged first and last values. If it does not, add a trusted gateway rate-limit control before relying on the application-level IP bucket.
3. **Credentials/storage:** SMTP app password, Telegram token and analytics token remain in server secret stores; give only test destination access or redacted logs.
4. **Cost:** No paid service is intrinsically required; provider quotas may apply. Mock tests and local logs are free but cannot prove delivery or gateway behavior.
5. **Tests unlocked:** SMTP/Telegram delivery, duplicate-send recovery, and trusted proxy assumption.
6. **Verification:** exactly one expected test message, one report row with `sent`, no customer details in logs, and observed gateway headers without recording raw visitor IPs in the report.

## Optional enhancements

### 7. Broader traffic and browser testing

1. **Open:** staging browser developer tools and a staging-only WAF/observability dashboard.
2. **Configure:** run browser journeys for CMS, payment return, media, and published content under the new CSP; identify the production `VITE_BLUEZO_CHAT_WEBHOOK_URL` origin without exposing its full path/token, then narrow `connect-src` from broad HTTPS to the verified host list. Add route-specific gateway limits if traffic warrants. Inspect WAF challenge behavior before enabling it for visitors.
3. **Credentials/storage:** test-only sessions and synthetic data; no production customer records.
4. **Cost:** Local browser testing, Semgrep, Deno audit and PostgreSQL tests are free; advanced WAF/monitoring tiers may cost extra and are optional.
5. **Tests unlocked:** CSP compatibility, distributed abuse and UX regression.
6. **Verification:** no unexpected CSP violations, no broken checkout/admin flows, and stable staging behavior under controlled load.
