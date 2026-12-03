# Consolidated security report — 3 December 2026

**Verdict: NOT READY for production promotion.** The feasible repository fixes below are complete locally. They are not deployed. Actual Paystack test-mode checkout/webhooks, production gateway behavior, and deployed infrastructure/header checks remain release gates. Full local Supabase Auth, PostgREST, Storage, RPC concurrency, Edge request, and Chromium route checks have now been run. No real payment, production mutation, customer export, or deployment occurred.

## Scope and sources

Reviewed the earlier report and vulnerability register, migration sequence, modified Edge Functions and frontend, tests, Git changes, and read-only Supabase/hosting metadata. The prior audit baseline was `ec50df9`. Existing unrelated untracked media and scripts were preserved. The prior `ugo-` reference concern was ruled out: `20261109214942_short_payment_references.sql` already permits that format.

## Code and architecture work completed locally

- **Atomic abuse accounting:** `portfolio_claim_attempt` serializes per visitor/purpose with a PostgreSQL transaction advisory lock, counts the trailing hour, and inserts in the same transaction. Payment, inquiry, chat, and transcription now fail closed on RPC failure. A new transcription attempt table has RLS and no browser policies.
- **Payment integrity:** `portfolio_settle_verified_payment` locks the order row and writes its receipt and paid state in one transaction after independent Paystack verification. One caller can receive `paid_new`; repeats receive `paid_existing`. It refuses mismatched amount, currency, and email and does not overwrite a refunded receipt. Checkout URLs are parsed and restricted to the exact HTTPS host `checkout.paystack.com` in both server and browser code. Signed webhook JSON primitives now return 400.
- **Administrator identity:** a private UUID allowlist and `portfolio_is_admin()` replace 31 email checks in RLS/Storage policies. The migration defaults to the existing email mode to avoid lockout. The CMS calls the database authorization function. **UUID mode is not enabled** and requires verified owner IDs and separate-user testing.
- **Scheduled reports:** the date row is claimed before sending Telegram, so parallel triggers cannot send multiple times for one date. An uncertain delivery is recorded as `delivery_unknown` and is not automatically resent. This chooses duplicate prevention over guaranteed delivery; manual reconciliation is required for uncertain outcomes.
- **Proxy identity:** all three visitor-facing limit paths use one parser for the last `X-Forwarded-For` hop, reject malformed addresses, and ignore `CF-Connecting-IP` supplied by direct callers. Gateway append behavior remains unverified; IP-based limits are not a complete distributed abuse control.
- **CSP:** Pages and Vercel now share an enforced policy with local executable scripts plus hashes for both JSON-LD build variants, restricted frame/media/form sources, and the earlier frame/base/object protections. Inline styles remain allowed because the CMS uses dynamic style attributes. HTTPS connections remain broadly allowed because the optional browser webhook host is environment-configured and unverified. Browser compatibility is still a staging gate.
- **Privacy operations:** an opt-in, service-role-only retention policy/function covers inquiries, chat messages, and attempt logs. All six draft categories are disabled until the owner approves periods and scheduling. Payment records are intentionally excluded from automatic deletion.
- **Supply chain:** Deno's audit found 21 advisories in pinned Nodemailer 7.0.10. The import and `deno.lock` now pin 10.6.2; `deno audit` reports no known vulnerabilities. The frontend React Router patch from the prior audit remains, and `npm audit` reports zero vulnerabilities.

The earlier local fixes for bounded body reads, malformed JSON, fail-closed chat accounting, browser headers, and dev Host validation remain present. See the updated [vulnerability register](03-VULNERABILITY-REGISTER.md) for finding-level status.

## Verification performed in this continuation

| Check | Result | Boundary |
|---|---|---|
| Isolated Node handler/config tests | **26 passed, 0 failed** | Provider and Supabase APIs are mocked. |
| Deno type checks with frozen lockfile | Passed for modified Edge Functions and shared modules | Types do not prove deployed behavior. |
| Production frontend build | Passed | Browser CSP journeys still required. |
| `npm run lint` | Exit 0 | Existing non-blocking warnings remain. |
| `npm audit --json` | 0 vulnerabilities, 119 dependencies | Frontend/npm graph only. |
| `deno audit` | No known vulnerabilities | Current Deno lock graph. |
| Local PostgreSQL 15 concurrency | 5 of 24 simultaneous inquiry claims admitted; 1 of 16 settlements newly paid; one receipt | Minimal isolated schema, not full Supabase Auth/Storage. |
| Synthetic admin migration | 31 policy rewrites; 0 remaining email literals in policy expressions; approved ID allowed and other ID with same email denied after temporary ID-mode switch | Test transaction rolled back; production mode unchanged. |
| Local retention function | Disabled by default; enabled test deleted only an expired attempt row | Not scheduled in production. |
| Semgrep community security audit | 0 findings; 23 applicable rules over 178 source/test/migration targets | A clean scan is not proof of no vulnerabilities. |
| Detect-secrets local scan | Hits reviewed as public publishable key, CSP hashes, public analytics IDs, and synthetic test secrets | No live secret was printed or copied into this report. |
| `git diff --check` | Passed | Line-ending warnings are informational. |
| Docker Desktop engine | `docker info` returned server 29.8.1 | Existing Docker configuration and unrelated containers were preserved. |
| Full isolated Supabase local stack | PostgreSQL 17, Auth, REST, Storage, Edge Runtime, Studio and gateway healthy; 25 ordered migration copies applied | Accessed via loopback, but Docker published test ports on all host interfaces; stack was stopped after testing. Historical migration filenames are not directly replayable by CLI. |
| Separate real JWT role tests | **34 passed** across anonymous, ordinary, legacy admin, and temporary UUID admin mode | Local synthetic users; UUID mode reverted and users deleted after test. |
| Local RLS catalog and cleanup | 18 of 18 `public.portfolio_*` tables have RLS; UUID mode is `false`; zero disposable Auth users remain | Checked in the local PostgreSQL 17 stack before shutdown. |
| Full-stack RPC concurrency | 5/24 inquiry claims admitted; 1/16 payment settlements newly paid; one receipt; anonymous RPC calls denied | Synthetic local order; provider verification remained mocked/separate. |
| Live local Edge Function checks | **9 passed** for methods, body limits, unsigned webhook, and unconfigured-service fail closed behavior | No external Paystack, SMTP, Telegram, model, or transcription credential used. |
| Local Chromium smoke | Seven routes rendered without page errors; anonymous admin boundary held | Dev server against local Supabase; production CSP and checkout redirect still need staging verification. |

Read-only connected Supabase catalog checks from the continuation confirmed RLS on all 16 existing `public.portfolio_*` tables; the security advisor reports leaked-password protection disabled. The five deployed functions are active, but metadata does not prove their source matches this checkout. A passive `HEAD` of `https://mrugo.dev/` returned 200 with `nosniff` and referrer policy but without the newly configured HSTS, frame, Permissions Policy, or CSP headers in the sampled response.

Read-only release-gate follow-up: the active `Mr Ugo Portfolio CMS` project contains confirmed, previously signed-in Auth users for both legacy allowlisted emails. Their UUIDs were observed but must be confirmed by the owner as the intended administrators before ID mode is enabled. Neither new security migration is present in the production schema, and the migration ledger retains historical timestamped versions that differ from the local filenames; a blind `supabase db push` is unsafe. The five deployed Edge Functions remain active with JWT verification on for chat/transcription and off for the public payment/inquiry endpoints. No production change was made. The reviewed release set is on `codex/security-release-gates`; unrelated untracked media/scripts were excluded.

After owner sign-in, read-only Paystack Dashboard inspection confirmed test mode and an existing masked test secret. **The test webhook URL targets the production Supabase payments function**, so a sandbox checkout must not be run until that test webhook is redirected to an isolated HTTPS test endpoint. No key was copied or revealed, and no transaction record was used. Read-only Cloudflare inspection confirmed `mrugo.dev` is an active Pages custom domain with SSL enabled. The Pages project has **no Git repository connection** and no project variables listed; it uses uploaded deployments. The current deployed site still lacks the new response headers. A production release must therefore upload the reviewed `dist` artifact explicitly after approval, and record its commit/hash; it cannot rely on Git auto-deployment.

## Local tooling and full-stack status

The owner reopened Docker Desktop; `docker info` confirmed the Linux engine, so no reinstall or configuration change was needed. Supabase CLI 2.122.1 was installed in a temporary directory. The repository's historical migration files have date-only, nonunique version prefixes and lexical order applies `admin_email_allowlist` before `portfolio_inbox`, causing a fresh direct `supabase start` to fail. `scripts/prepare-isolated-supabase.ps1` copies the unchanged migration files into a disposable workdir with unique, dependency-ordered versions. All 25 copies applied successfully in the local full stack. This local helper does **not** repair the production migration ledger; production deployment must use the existing applied history and apply only reviewed pending migrations. The Edge Runtime CLI initially attached to its own network; connecting that local container to the dedicated isolated network allowed gateway tests. A final port inspection showed Supabase CLI published API, database, Studio and Mailpit ports on `0.0.0.0` and `[::]` despite the dedicated network; the stack was immediately stopped, all test users had been deleted, and no Supabase test containers or listeners remain. Future local runs must verify host binding or enforce inbound firewall isolation before starting. Deno audit and frozen type checks were rerun successfully. Semgrep and detect-secrets supplied free local scanning. ZAP/Trivy/Gitleaks and production DAST/container scans are not claimed.

## Residual risks and release gates

1. **Paystack:** redirect the test webhook from the production Supabase project to an isolated HTTPS endpoint, then execute real test-mode hosted checkout, callback/cancellation, webhook delivery and replay, provider mismatch, cross-order access, signed URL expiry, and concurrent verification. No sandbox transaction has been made.
2. **Authorization:** local distinct anonymous, ordinary and synthetic admin JWT tests passed across representative private/public tables and private Storage. The temporary immutable-ID mode passed and was reverted. Confirm the legitimate production admin UUIDs and separately verify email-change/linked-identity continuity before activating UUID mode. The production flag remains off.
3. **Infrastructure:** verify actual proxy header handling, Cloudflare TLS/WAF/DNS/Pages build and secret scopes, Supabase Auth settings and backups, deployed function versions, live CSP/headers and 413/429 behavior after an approved release. The CSP's inline-style exception and broad HTTPS image/connection sources remain constraints.
4. **Operations:** approve retention periods and deletion workflow, schedule the opt-in cleanup, reconcile `delivery_unknown` reports, test SMTP/Telegram with controlled destinations, and monitor dependencies. A perfect exactly-once external Telegram delivery guarantee is unavailable without provider-side idempotency.
5. **Abuse:** the database claim closes concurrent count/insert overshoot, but an attacker who can rotate identities/IPs can still distribute requests. Verify gateway address handling and add edge rate controls appropriate to actual traffic.

## Deployment preparation and owner actions

The exact dashboard steps, credentials, secure storage, costs/free alternatives, dependent tests, and verification criteria are in [OWNER-SETUP-GUIDE.md](OWNER-SETUP-GUIDE.md). No live payment key or customer export is requested.

After owner approval, apply `20261203_admin_identity_preparation.sql` and `20261203_atomic_security_operations.sql` **before** deploying the updated functions or frontend. Keep `use_user_ids=false`. Deploy all modified Edge Functions and shared modules, then the frontend and Pages/Vercel headers from the same reviewed commit. Run synthetic smoke tests and browser CSP checks; roll back the release if checkout, settlement, CMS access, or inquiry delivery regresses. Enable UUID mode and retention only in separately reviewed steps after the respective owner decisions and role tests. Do not change this verdict to ready until every mandatory release gate has recorded evidence.
