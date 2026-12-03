# Security regression tests and validation

**Current result:** 26 isolated Node tests, 34 real local Supabase JWT/Storage checks, nine live Edge request checks, and seven Chromium route smoke checks passed. Full local Supabase RPC concurrency admitted 5/24 inquiry claims and 1/16 newly paid settlements. Deno checks with frozen lockfile, production build, lint, and `git diff --check` passed; npm and Deno audits reported no known vulnerabilities. The earlier 17- and 18-test counts below are historical snapshots.

Historical continuation on 3 December 2026: independently reran the suite after adding signed webhook primitive cases: **18 passed, 0 failed**. Deno checks for the shared reader and five functions, `npm run build`, `npm audit --json` (0 vulnerabilities), and `git diff --check` passed. At that point Docker was unavailable and no isolated database or Paystack sandbox transaction had been tested; the current local full-stack results above supersede that status.

Executed on 3 Dec 2026:

- `node --experimental-strip-types --test tests/*.test.mjs`: 17 passed, 0 failed. Includes four bounded-body tests, six mocked Paystack handler tests, four mocked Bluezo chat handler tests, and three mocked enquiry handler tests. The handler tests transpile the checked-in Edge Function source and replace service integrations with in-memory mocks; they do not test a Supabase deployment.
- `npm run build`: passed (`tsc -b && vite build`); Vite reported a large chunk advisory, not a build failure.
- `npx --yes deno check --node-modules-dir=none` on the shared body reader and all five Edge Functions: passed after correcting byte-array and `EdgeRuntime` type declarations. This checks source types, not deployed runtime configuration.
- `npm run lint`: exit 0; existing React hook/purity warnings remain.
- `git diff --check`: passed after the final edit.
- Local Vite Host check: ordinary `127.0.0.1` request returned 200; a request with `Host: attacker.example` returned 403.
- `npm sbom --sbom-format cyclonedx --omit=dev`: passed (output was discarded; no SBOM artifact committed).
- `npm audit --json`: initial request failed with `ECONNRESET`; retry found two high-severity React Router advisories. After upgrade to 7.18.5, the scan reported 0 vulnerabilities across 119 dependencies.
- Pattern-based tracked/history secret scan: no matches in the five categories documented in `10-DEPENDENCY-AND-SECRETS-AUDIT.md`.

Migration scan: 16 `CREATE TABLE` statements for application tables and 16 corresponding RLS-enable statements were found. This is a static check, not a live authorization test.

Read-only Supabase connector checks found all 16 live portfolio tables with RLS enabled and the expected restricted policy shapes. These checks did not impersonate anonymous or authenticated users or inspect customer rows. The Supabase security advisor reported that leaked-password protection is disabled.

Current continuation: local Supabase applied all 25 dependency-ordered migration copies; 34 Auth/REST/Storage checks with real JWTs, 24-way atomic claim and 16-way settlement concurrency, nine live Edge request checks, and seven Chromium route smoke checks passed. Paystack sandbox flow, full browser E2E/mobile and real external notification delivery remain open.
