# Incident response guide

If payment, contact, chat, or credential abuse is suspected:

1. Preserve timestamped, sanitized evidence from Cloudflare, Supabase Edge Function logs, Paystack, and Telegram delivery logs. Do not paste full request bodies, access tokens, card data, or customer messages into an incident ticket.
2. Contain the affected integration: limit the public endpoint at Cloudflare, disable a compromised service credential, or temporarily hide a risky feature while preserving the site and payment records. Avoid destructive database changes.
3. For payment anomalies, reconcile each local order/reference with Paystack's authoritative transaction status, amount, currency, and customer email. Do not infer payment from the browser callback.
4. Rotate/revoke exposed provider credentials through their official dashboards, update Supabase/Cloudflare secret stores, and redeploy only after validating the replacement. Do not rewrite shared Git history without owner approval.
5. Identify affected records and notification obligations with the owner and appropriate adviser. Document the decision and timeline without exposing personal data.
6. Restore from a known-good deployment, retest the original failure, and monitor for recurrence.

Maintain a private contact list for Cloudflare, Supabase, Paystack, Telegram, Meta/WhatsApp, and Gmail account owners; this repository does not contain an approved incident contact roster.
