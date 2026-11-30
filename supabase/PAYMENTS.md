# Paystack payment setup

The portfolio uses the deployed Supabase Edge Function `payments`. The browser never receives a Paystack secret key. Card or bank details are entered on Paystack's hosted checkout.

1. `PAYSTACK_SECRET_KEY` is stored in **Supabase → Edge Functions → Secrets**. It was replaced with the live key on 29 November 2026. Do not put this key in `.env.local`, any `VITE_` variable, or chat.
2. Paystack's **live** dashboard has the webhook URL `https://dahzqrnoypdadspgarjb.supabase.co/functions/v1/payments/webhook`. If Paystack provides a `whsec_` signing secret, also set `PAYSTACK_WEBHOOK_SECRET` in Supabase. The handler validates the new `Paystack-Signature` format or Paystack's legacy `x-paystack-signature` format.
3. Deploy the site to Vercel first. Add the assigned `https://...vercel.app` origin to `PORTFOLIO_ORIGINS` in Supabase as a comma-separated exact origin. Localhost and same-network ports 5173–5179 are allowed for preview. Add each future custom domain as a separate exact origin before using checkout there.
4. A ₦500 live support payment succeeded on 29 November 2026 and its Telegram alert arrived. The first return page lost its browser checkout record, so the deployed `recover-status` endpoint now verifies a support reference with Paystack; that reference returned `paid` in a direct check. Before public launch, verify the updated return page in a browser and confirm the receipt is visible in the CMS. Cancelled checkout must not create a receipt.
5. Support selections shown in USD use a current USD/NGN quote, but Paystack charges NGN and settles to the configured NGN account. The customer sees the NGN charge before checkout. An actual USD charge still requires separate Paystack approval and a supported USD payout account.

Apple Pay and Google Pay are enabled in the Paystack dashboard and are offered by Paystack Checkout only when the customer's device, card, location, and merchant account qualify. The site does not collect wallet or card data. Apple Pay on a future public domain may require Paystack domain verification; localhost is not a public domain. Dollar quotes use the ExchangeRate-API open endpoint with attribution in the Support form. If a fresh quote cannot be obtained, USD checkout fails closed; NGN support remains available.

For source code and e-books, publish a product only after uploading its private file. The server resolves the price from the product database and refuses checkout when no file is attached. A confirmed purchaser gets a short-lived signed download link. Keep the return-page reference and browser tab until the download finishes.

Receipts contain only reference, item, buyer email, amount, currency, and verification time. Paystack retains the payment instrument details. The live key and webhook are configured; the CMS receipt and public return page still need a browser check.
