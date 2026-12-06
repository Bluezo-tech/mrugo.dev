# Owner setup guide — 6 December 2026

The Paystack sandbox, isolated Supabase role tests, production migrations, functions and Pages upload are complete. The owner corrected Gmail SMTP on 5 December and signed in on 6 December. A fresh in-app tab opened the authenticated CMS. Production UUID mode is active with the approved account as its sole administrator; database tests allowed that ID and denied an unapproved ID with the same email. Use only synthetic data for further testing. Never send live payment keys, SMTP passwords, OTPs, or customer exports in chat. Store credentials only in their service dashboard or an ignored local file.

## Mandatory release blockers

None identified after the administrator cutover and same-origin preview header correction. The desktop CMS preview has not been visually retested because the in-app browser viewport showed the mobile layout. The live headers are correct; perform the recommended browser check below.

## Completed administrator setup

### 1. Administrator email and session

The owner saved a Gmail app password with the full Gmail SMTP username. A controlled code request succeeded and the owner signed in; the auditor opened the authenticated CMS in a fresh browser tab. No paid upgrade was needed. If delivery regresses, open [Supabase Dashboard](https://supabase.com/dashboard) → project `dahzqrnoypdadspgarjb` → **Authentication → Logs** and **Emails → SMTP Settings**. Keep any replacement credential in Supabase or a password manager; never send it in chat.

### 2. Immutable administrator identity

Supabase Auth had one confirmed, recently signed-in `bluezotech@gmail.com` account. Its UUID is the only row in `portfolio_private.admin_user_ids`; `portfolio_private.admin_auth_config.use_user_ids=true`. Production simulated authenticated checks returned true for that ID and false for another ID carrying the same email. A fresh browser tab opened the signed-in CMS after cutover. The old `ugodesktop@gmail.com` account is not an approved ID. Keep service-role and database credentials in Supabase, never the browser bundle. No upgrade was required.

## Recommended improvements

### Desktop CMS preview

Open [mrugo.dev/admin](https://mrugo.dev/admin) in a desktop-width browser, select **Pages**, and confirm the embedded site preview loads and clicking an element opens its editor. The previous deployment blocked that iframe with `DENY`/`'none'`; current deployment `60ca4b33` serves `SAMEORIGIN`/`'self'`, verified by live HEAD. No credential beyond the existing admin OTP is needed and no paid service is required. If the preview still fails, share a screenshot or browser console message, without customer data.

### Retention and deletion

Open Supabase Dashboard → **SQL Editor**. Review privacy and accounting obligations, approve `keep_days` for inquiries, chat and attempt logs in `portfolio_retention_policy`, and enable only approved categories. Run a dry-run count and backup, then schedule restricted `portfolio_delete_expired_data()` through Supabase Cron or a server job. Verify only enabled expired rows are removed. Do not auto-delete payment records without an accounting decision. The SQL function and manual runs need no upgrade; hosted scheduling availability depends on plan. Use service-role credentials only in a secret manager.

### Gateway, TLS and mail DNS

Open Cloudflare → `mrugo.dev` → **DNS**, **SSL/TLS**, **Security/WAF**, and Supabase → **Edge Function Logs**. Verify how the gateway appends `X-Forwarded-For` for direct calls and add gateway rate controls if it cannot provide a trusted peer. Review whether Full (strict) is safe for all actual origins before changing the current Full mode. Decide whether `@mrugo.dev` sends/receives mail; then publish appropriate SPF, DKIM and DMARC records. Verify with public DNS queries and controlled synthetic traffic. No credential is needed for read-only review; advanced WAF features may be paid, while basic DNS/TLS checks are free.

### Report delivery

Use a synthetic Telegram test destination and Supabase Edge Function Logs to verify the scheduled daily report. If a report is `delivery_unknown`, check Telegram before any manual resend. The design prevents automatic duplicate sends but cannot guarantee delivery. Store bot tokens only in Supabase secrets. A free test bot/chat is sufficient.

## Optional enhancements

- With Docker Desktop closed, open the live site and test text and microphone support with a synthetic question. Text chat already answered from the hosted function; microphone capture was not verified. Docker is needed for **local** Supabase tests only, not for live support. Browser microphone permission is required for voice; no paid upgrade is needed for this check, though model usage may incur existing provider costs.
- Run broader browser journeys under the deployed CSP, a declined **test-mode** Paystack checkout, a scoped DAST scan and backup restore drill. Use only test credentials and data. Do not change the live webhook or start a real payment. Free local scanners and a local Supabase stack can cover most of this work.
- Review Supabase's leaked-password-protection advisor if password sign-in is enabled later. The CMS currently uses OTP. The `portfolio_is_admin()` authenticated EXECUTE advisor describes an intentional boolean RLS helper; anon EXECUTE is revoked. A paid Supabase tier may be required for leaked-password protection, but it is not required for current OTP sign-in.

Cloudflare Pages `mrugo` has no Git auto-deployment. For any later release, build with `VITE_PUBLIC_SITE_URL=https://mrugo.dev`, upload reviewed `dist` to **Workers & Pages → mrugo → Create deployment → Production**, and verify root/nested headers and routes. The current reviewed deployment is `60ca4b33-d552-4eee-9065-defdc1db080f`. Do not assume a Git push deploys Pages.
