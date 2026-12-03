# Data privacy and email security

**Continuation:** Added disabled-by-default retention settings and a service-role-only cleanup function; owner approval and scheduling remain. Nodemailer was upgraded to 10.6.2 after Deno reported 21 advisories; `deno audit` now reports no known vulnerabilities. Controlled SMTP delivery remains untested.

`submit-inquiry` validates field lengths, reply-method choices, and source, uses a honeypot, records a rate-limit attempt, saves a private enquiry, and triggers a Gmail acknowledgement through server-side Nodemailer credentials. The acknowledgement uses a fixed sender/subject and plain-text body; user input is not placed into arbitrary SMTP headers. WhatsApp and Telegram alerts include enquiry details for the configured owner destination. The new streaming limit prevents unbounded request allocation. Three isolated tests confirmed invalid requests and rate-limit failures do not save or notify, while a valid synthetic form saves before mocked notifications.

Stored personal data includes names, emails, phone/WhatsApp numbers, messages, chat conversations/session IDs, and payment references/contact details. `src/pages/Privacy.tsx` discloses these categories and aggregate analytics. The source does not define explicit retention/deletion jobs for enquiries and chat, nor a documented operational process for subject requests. An owner should set retention periods, deletion procedure, backups, and notification access appropriate to Nigerian data-protection obligations. This is a process gap, not a claim of legal noncompliance.

No Gmail credentials or customer records were viewed, copied, or used in testing. Email/WhatsApp delivery and SPF/DKIM/DMARC were not actively verified.
