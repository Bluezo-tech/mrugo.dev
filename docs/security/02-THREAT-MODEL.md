# Threat model

Method: STRIDE applied to the browser–Supabase–provider boundaries.

- **Spoofing:** forged browser metadata could influence rate-limit identity; unverified or compromised admin identity could reach CMS data. Controls: Supabase Auth/RLS and server-side rate tracking. Production Auth configuration still needs review.
- **Tampering:** clients could change payment amounts or references. Controls: server-resolved product prices, order-bound access token, Paystack amount/currency/email verification, signed webhook.
- **Repudiation:** webhook and report delivery need durable evidence. Orders and receipts are recorded; report send and database insert are not atomic, so retry may duplicate a Telegram report.
- **Information disclosure:** enquiries, chat history, receipts, and private product files are protected assets. Controls: private tables/storage RLS and short-lived signed downloads. Verify live policies and retention.
- **Denial of service:** public chat, transcription, payment initialization, and form submission incur external cost. Bounded request reads and hourly counters help, but distributed abuse and race conditions remain possible.
- **Elevation of privilege:** admin RLS policies use an email allowlist from the JWT; confirm production signup/verification and linked-identity settings, and consider immutable user IDs for long-term authorization.

[Supabase's RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) distinguishes user-editable metadata from trusted authorization claims. The current allowlist uses the JWT email claim, not user metadata, but live Auth policy still needs verification.

Assets: service/provider credentials, paid files, customer contact records, payment records, admin edits, and provider quotas. Actors include anonymous visitors, automated bots, compromised admin accounts, and compromised integrations. No production stress test or customer-record access was performed.
