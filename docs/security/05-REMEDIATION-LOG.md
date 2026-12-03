# Remediation log

**Continuation (3 December 2026):** Added atomic request claims, transactional payment settlement, non-activating UUID admin preparation, claim-first visitor reporting, shared forwarded-address parsing, exact Paystack checkout-host validation, transcription throttling, opt-in retention, and fuller CSP. Upgraded Deno Nodemailer to 10.6.2 and added a lockfile. See the current register and final report for verification limits and deployment order.

- SEC-01: Added `supabase/functions/_shared/requestBody.ts` and replaced unbounded `text()`/`arrayBuffer()` reads in four public Edge Functions. Requests exceeding each existing limit now stop while streaming and return 413. `tests/requestBody.test.mjs` proves the shared primitive's boundary behavior.
- SEC-02: `bluezo-chat` now checks its attempt insertion and fails closed with 503 if accounting fails.
- SEC-03: `payments` now uses the last `X-Forwarded-For` hop when Cloudflare's connecting-IP header is absent, aligning with the enquiry handler. This depends on the trusted proxy appending the last hop; verify the deployed platform's behavior.
- SEC-04: Added HSTS, frame denial, a limited CSP (`frame-ancestors`, `base-uri`, `object-src`), MIME sniffing protection, a referrer policy, and a narrow Permissions Policy in `public/_headers` and `vercel.json`. These are configuration changes only until deployed.
- SEC-05: Removed Vite's `allowedHosts: true` override. The default Host validation protects local development from arbitrary DNS hostnames.
- SEC-06: Reject JSON values that are not top-level objects in `payments` and `bluezo-chat` before accessing their fields. These now return 400 rather than an unhandled function error.
- SEC-07: Upgraded `react-router-dom` and its `react-router` dependency from 7.18.4 to 7.18.5 in `package.json` and `package-lock.json`. A fresh npm advisory scan reports zero vulnerabilities.
- Availability hardening: added finite timeouts to exchange-rate lookup and Paystack initialize/verify calls, so stalled providers cannot hold a request indefinitely. This was not counted as a separate confirmed exploit.

No existing unrelated untracked files were staged, removed, or edited. No production deployment or infrastructure mutation was performed.
