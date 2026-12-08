// Controlled provider-only sandbox check. No production order or customer data.
import { randomBytes } from 'node:crypto'

const key = process.env.PAYSTACK_SECRET_KEY
if (!key?.startsWith('sk_test_')) throw new Error('A Paystack TEST secret is required')
const [action, reference] = process.argv.slice(2)
const headers = { Authorization: `Bearer ${key}` }

if (action === 'initialize') {
  const ref = `security-${randomBytes(10).toString('hex')}`
  const email = `security-${randomBytes(5).toString('hex')}@example.com`
  const response = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, amount: 50000, currency: 'NGN', reference: ref,
      callback_url: 'https://mrugo.dev/payment/return', channels: ['card'],
      metadata: { purpose: 'isolated-security-sandbox-check' } }),
    signal: AbortSignal.timeout(15000),
  })
  const result = await response.json()
  if (!response.ok || result.status !== true || result.data?.reference !== ref) {
    throw new Error(`Sandbox initialization failed (${response.status}): ${String(result.message ?? 'provider rejected request').slice(0, 120)}`)
  }
  const checkout = new URL(result.data.authorization_url)
  if (checkout.protocol !== 'https:' || checkout.hostname !== 'checkout.paystack.com') throw new Error('Untrusted checkout URL')
  console.log(JSON.stringify({ reference: ref, checkout_url: checkout.href, amount_minor: 50000, currency: 'NGN' }))
} else if (action === 'verify') {
  if (!/^(?:security-|ugo-)[0-9a-f]{20}$/.test(reference ?? '')) throw new Error('Invalid synthetic reference')
  const response = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
    headers, signal: AbortSignal.timeout(15000),
  })
  const result = await response.json()
  if (!response.ok || result.status !== true || result.data?.reference !== reference) throw new Error('Sandbox verification failed')
  if (result.data.amount !== 50000 || result.data.currency !== 'NGN' ||
      !String(result.data.customer?.email ?? '').endsWith('@example.com')) throw new Error('Synthetic order integrity mismatch')
  console.log(JSON.stringify({ reference, provider_status: result.data.status, amount_minor: result.data.amount,
    currency: result.data.currency, synthetic_email: true }))
} else {
  throw new Error('Usage: node scripts/paystack-sandbox-check.mjs initialize | verify <synthetic-reference>')
}
