# Telegram and visitor-report security

**Continuation:** The report date is now claimed before Telegram delivery. Parallel isolated triggers sent once; uncertain delivery stays `delivery_unknown` for manual reconciliation rather than automatic replay. Provider-side exactly-once delivery remains unavailable.

`_shared/telegram.ts` reads the bot token and destination chat ID from Edge Function secrets. It sends messages only to the configured destination and chunks long texts. No public Telegram command or Telegram webhook handler exists in this repository. Enquiry and payment notifications originate from server-side verified workflows.

The Cloudflare scheduled Worker calls `daily-visitors` with `REPORT_TRIGGER_SECRET`; the Supabase function compares SHA-256 digests before querying analytics and sending to a configured Telegram chat. The function records a report date to avoid ordinary repeated sends. The external Worker secret, Cloudflare analytics token scope, and production schedule were not inspected. A send followed by database failure can lead to a duplicate report on retry, and concurrent calls can race. No Telegram message was sent during this audit.

**Verdict:** credential placement is appropriate in source; live secret scope, delivery, replay behavior, and bot permissions need owner-side verification.
