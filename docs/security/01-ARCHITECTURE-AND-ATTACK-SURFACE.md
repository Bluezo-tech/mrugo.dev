# Architecture and attack surface

## Components and data flows

1. Public browser receives a Vite-built React SPA from Cloudflare Pages at `mrugo.dev`; `vercel.json` also supports a Vercel deployment. The browser has a Supabase publishable key, which is intended to be public.
2. Browser reads published CMS rows through Supabase PostgREST under RLS. Admin UI uses Supabase Auth and RLS policies to edit CMS content, products, storage, enquiries, receipts, and chat history.
3. Contact/Hire forms call `submit-inquiry`, which validates input, writes private enquiry rows with a service credential, then sends private Telegram/WhatsApp alerts and a Gmail acknowledgement.
4. Bluezo chat calls `bluezo-chat`, which stores conversation turns in a private table and invokes Google Gemini. Voice transcription calls `bluezo-transcribe`, which forwards audio to Groq.
5. Support and product checkout call `payments`. The function creates a server-priced order, initializes Paystack hosted checkout, and confirms status through Paystack verification. A signed Paystack webhook is another settlement path. Paid private products receive a 60-second Supabase Storage signed URL.
6. A Cloudflare Worker scheduled daily calls `daily-visitors` with a secret. The function reads Cloudflare analytics and sends a Telegram report, recording the report date in Supabase.

## Trust boundaries

- Browser input, `Origin`, forwarding headers, chat history, CMS values, and Paystack return parameters are untrusted.
- Supabase Edge Functions hold service keys and provider credentials; none should be bundled into the SPA.
- Supabase RLS is the boundary for direct browser database and storage access.
- Paystack verification, not the browser return page, is the payment authority.
- Telegram, WhatsApp, Gmail, Gemini, Groq, and Cloudflare analytics are external services that receive limited task data.

Public endpoints: `submit-inquiry`, `bluezo-chat`, `bluezo-transcribe`, and `payments/{region,quote,initialize,status,recover-status,download}`. Secret-bearing endpoints: `payments/webhook` and `daily-visitors`. Admin routes are browser UI; RLS and Storage policies, not route hiding, enforce authority. See source files under `supabase/functions/`, `supabase/migrations/`, `src/lib/`, and `cloudflare/`.
