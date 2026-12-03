# Paystack security

**Continuation:** Settlement is now a single row-locked PostgreSQL transaction after provider verification, and checkout requires the exact HTTPS Paystack host. Local concurrency yielded one `paid_new` in 16 calls and one receipt. The sandbox gate remains open; any statements below about separate receipt/order writes describe the earlier implementation.

The checked-in `payments` function keeps `PAYSTACK_SECRET_KEY` server-side. It resolves product amount/currency from `portfolio_products`; support amount has bounded server validation. It creates a random reference and separate random access secret, storing only the SHA-256 hash. Browser success cannot itself mark an order paid. Settlement calls Paystack verify and compares reference, amount, currency, and buyer email before writing a receipt and changing order state. The webhook checks an HMAC signature over the raw request body and limits payload size; the legacy signature path uses the Paystack secret key. Paid downloads need both the matching access secret and paid order state before a 60-second signed Storage URL is issued.

Code review and isolated handler tests show core payment trust boundaries are present. The local body-read fix is pending deployment. `recover-status` deliberately exposes only paid/pending for support references; it does not reveal purchaser details or grant downloads. A repeated paid webhook was tested with an in-memory database mock and did not duplicate the receipt/notification. Simultaneous settlement and actual Postgres uniqueness still deserve a sandbox concurrency test.

The raw-body HMAC and 300-second timestamp logic were compared with [Paystack's official webhook guidance](https://paystack.com/docs/payments/webhooks/). This is a source comparison, not a live signed-event test.

**Verdict:** isolated handler tests passed; end-to-end integration remains unverified. An isolated Paystack test account, Supabase test database, concurrent/replayed event cases, and return-page browser test are required before the payment release gate can pass. Live key rotation was not attempted. No real payment was initiated.
