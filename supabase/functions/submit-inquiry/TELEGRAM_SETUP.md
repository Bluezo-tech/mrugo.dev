# Private Telegram alerts

Contact and Hire Me messages are stored in `portfolio_inquiries` before an alert is attempted. Verified payments create a `portfolio_receipts` row before an alert is attempted. An alert failure does not undo either record.

1. Create a bot using the verified `@BotFather` account. Open the new bot's chat and send `/start` from the Telegram account that should receive alerts.
2. Obtain that private chat ID using the bot's `getUpdates` API. Keep the ID and token out of the repository and chat. Do not use a group chat ID unless alerts are intentionally meant for the group.
3. In the Supabase project, set Edge Function secrets `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. The same secrets must be available to both `submit-inquiry` and `payments`. Never use a `VITE_` variable for either secret.
4. Deploy both Edge Functions. Submit one test Contact enquiry and one test Hire Me enquiry. Confirm each is in the CMS and its full message arrives in the private Telegram chat.
5. Make one Paystack **test** Support payment. Confirm the verified receipt appears in the CMS and a Telegram receipt summary arrives with the matching amount, currency, and reference. No alert is sent for pending or failed payments.

The bot sends only to the configured private chat. It never messages visitors. Long enquiries may arrive as multiple consecutive Telegram messages because `sendMessage` has a length limit. The receipt alert is a text summary of the verified CMS receipt, not a PDF attachment.
