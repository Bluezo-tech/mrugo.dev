# Consolidated security report — updated 6 December 2026

## Verdict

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
4. **Optional:** live microphone test, broader deployed CSP journeys, declined Paystack test card, production DAST and backup restore drill. No live Paystack charge is needed.

Supabase's advisor reports leaked-password protection disabled, potentially plan dependent; the CMS uses email OTP. It also flags authenticated EXECUTE on `portfolio_is_admin()`, an intentional boolean SECURITY DEFINER helper for RLS. Anon EXECUTE is revoked and the function does not return private rows.

See [OWNER-SETUP-GUIDE.md](OWNER-SETUP-GUIDE.md) for exact steps and [03-VULNERABILITY-REGISTER.md](03-VULNERABILITY-REGISTER.md) for finding-level status. Production changes were made under the owner's conditional approval after the sandbox gate passed. No production customer data was exported.
