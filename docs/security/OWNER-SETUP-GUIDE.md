# Owner setup guide — 5 December 2026

The Paystack sandbox, isolated Supabase role tests, production migrations, functions and Pages upload are complete. Use only synthetic data for further testing. Never send live payment keys, SMTP passwords, OTPs, or customer exports in chat. Store credentials only in their service dashboard or an ignored local file.

## Mandatory release blockers

### 1. Repair production administrator email

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → project `dahzqrnoypdadspgarjb` → **Authentication → Logs**. Find the latest failed OTP request for `bluezotech@gmail.com` and confirm the SMTP error. Earlier logs showed Gmail `535 5.7.8`.
2. Open **Authentication → SMTP Settings**. Confirm sender and SMTP username, then replace the rejected password with a current Google app password, or configure a transactional SMTP provider. Enter and save the credential yourself in Supabase; this changes an authentication credential.
3. Keep the password in Supabase's secret settings or a password manager. Do not add it to Git, send it in chat, or place it in a URL. No Paystack credential or real customer data is required.
4. Open [live admin sign-in](https://mrugo.dev/admin), request a code for `bluezotech@gmail.com`, and complete sign-in. Verify no email error appears and the CMS loads. This is the production Auth delivery and admin continuity test.
5. Google app passwords generally require an eligible account with two-step verification; a transactional SMTP provider may offer a free tier but could charge after quota. Local Supabase Mailpit is free for application tests but cannot prove production email delivery. No subscription upgrade is inherently required by the repository.

### 2. Confirm immutable administrator identity

1. After successful sign-in, open Supabase Dashboard → **Authentication → Users** and locate the confirmed `bluezotech@gmail.com` user. Record its immutable Auth `id` in a restricted release record. Do not retain `ugodesktop@gmail.com` as admin.
2. In **SQL Editor**, insert only the verified ID into `portfolio_private.admin_user_ids`. Check the existing schema and use a reviewed transaction. Verify `portfolio_is_admin()` returns true in that user's session and false for an ordinary synthetic account, including one presenting a stale matching email.
3. Only after those checks, set `portfolio_private.admin_auth_config.use_user_ids=true` in a reviewed transaction. Recheck the legitimate CMS session and ordinary-user denial. Revert the flag to false if the legitimate administrator loses access. The current production migration leaves it false to avoid lockout.
4. Use each account's own OTP/session. Keep service-role or database credentials in Supabase, never the browser bundle. This test depends on the SMTP repair above. Supabase local Auth testing was free; production cutover requires no new subscription.

## Recommended improvements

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

Cloudflare Pages `mrugo` has no Git auto-deployment. For any later release, build with `VITE_PUBLIC_SITE_URL=https://mrugo.dev`, upload reviewed `dist` to **Workers & Pages → mrugo → Create deployment → Production**, and verify root/nested headers and routes. The current reviewed deployment is `596c3087-185c-4e63-b9da-47079a53a63c`. Do not assume a Git push deploys Pages.
