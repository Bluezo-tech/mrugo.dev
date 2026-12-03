# Owner action items and release gates

The detailed, current steps are in [OWNER-SETUP-GUIDE.md](OWNER-SETUP-GUIDE.md). This checklist tracks their release status as of 3 December 2026.

| Gate | Status |
|---|---|
| Isolated full Supabase Auth/Storage/Edge runtime with anonymous, ordinary-user, and intended-admin JWTs | **Open** — local PostgreSQL SQL tests are narrower. |
| Actual Paystack test-mode hosted checkout, webhook delivery/replay, cancellation, and cross-order denial | **Open** — no sandbox transaction. |
| Confirm immutable administrator IDs and safely test/activate UUID mode | **Open** — migration defaults to legacy email mode. |
| Review Cloudflare/Supabase settings and verify deployed functions, CSP, headers, TLS, secrets, and backups | **Open** — no deployment or dashboard mutation. |
| Approve retention periods and schedule cleanup; test controlled email/Telegram delivery | **Open** — retention disabled by default. |
| Review and approve production deployment | **Open** — no deployment authorized. |

No live payment secret, real transaction, or customer export is requested. The production verdict in [14-FINAL-SECURITY-REPORT.md](14-FINAL-SECURITY-REPORT.md) remains **NOT READY** until these gates have recorded evidence.
