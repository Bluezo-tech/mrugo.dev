import nodemailer from 'npm:nodemailer@10.6.2'

export async function acknowledgeInquiry(name: string, email: string, inquiryId: string) {
  const password = Deno.env.get('GMAIL_APP_PASSWORD')
  if (!password) {
    console.error(`Email acknowledgement not configured for inquiry ${inquiryId}`)
    return
  }

  const from = 'bluezotech@gmail.com'
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: from, pass: password },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 8000,
  })

  try {
    await transport.sendMail({
      from: `Bluezo Tech <${from}>`,
      to: email,
      subject: 'We received your enquiry',
      text: `Hello ${name},\n\nThank you for contacting me. I’m following up on your enquiry.\n\nBest,\nUgo`,
    })
  } catch {
    // The enquiry is already saved; email delivery must not turn it into a failed submission.
    console.error(`Email acknowledgement failed for inquiry ${inquiryId}`)
  } finally {
    transport.close()
  }
}
