import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'

const base = process.env.LOCAL_SUPABASE_URL
assert.match(base ?? '', /^http:\/\/(127\.0\.0\.1|localhost):54321$/)
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY
const secret = process.env.PAYSTACK_SECRET_KEY
assert.ok(service && /^sk_test_[A-Za-z0-9]+$/.test(secret ?? ''))
const headers = { apikey: service, Authorization: `Bearer ${service}`, 'content-type': 'application/json' }
const orders = await fetch(`${base}/rest/v1/portfolio_payment_orders?select=reference,status,amount_minor,buyer_email&status=eq.paid`, { headers }).then((r) => r.json())
assert.equal(orders.length, 1, 'Use only the isolated stack with one paid synthetic order')
const original = orders[0]
assert.match(original.reference, /^ugo-[0-9a-f]{20}$/)
const update = async (fields) => {
  const response = await fetch(`${base}/rest/v1/portfolio_payment_orders?reference=eq.${original.reference}`, {
    method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify(fields),
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).length, 1)
}
const signedWebhook = async () => {
  const body = JSON.stringify({ event: 'charge.success', data: { reference: original.reference } })
  const signature = createHmac('sha512', secret).update(body).digest('hex')
  return fetch(`${base}/functions/v1/payments/webhook`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, body,
  })
}
try {
  await update({ status: 'pending', amount_minor: original.amount_minor + 100 })
  assert.equal((await signedWebhook()).status, 400, 'Provider amount mismatch must fail')
  await update({ amount_minor: original.amount_minor, buyer_email: 'different-synthetic@example.com' })
  assert.equal((await signedWebhook()).status, 400, 'Provider email mismatch must fail')
} finally {
  await update({ status: original.status, amount_minor: original.amount_minor, buyer_email: original.buyer_email })
}
console.log('PASS provider amount and email mismatches rejected; local synthetic order restored')
