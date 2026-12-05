import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const base = process.env.LOCAL_SUPABASE_URL
assert.match(base ?? '', /^http:\/\/(127\.0\.0\.1|localhost):54321$/)
const anon = process.env.LOCAL_SUPABASE_ANON_KEY
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY
const secret = process.env.PAYSTACK_SECRET_KEY
assert.ok(anon && service && /^sk_test_[A-Za-z0-9]+$/.test(secret ?? ''))
const { reference, access } = JSON.parse(readFileSync(path.join(process.env.TEMP, 'portfolio-security-checkout.local'), 'utf8'))
const origin = 'http://localhost:5173'
const post = async (action, body) => {
  const response = await fetch(`${base}/functions/v1/payments/${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}`, Origin: origin },
    body: JSON.stringify(body),
  })
  return { status: response.status, data: await response.json() }
}
const receiptCount = async () => {
  const response = await fetch(`${base}/rest/v1/portfolio_receipts?select=provider_reference&provider_reference=eq.${encodeURIComponent(reference)}`, {
    headers: { apikey: service, Authorization: `Bearer ${service}` },
  })
  assert.equal(response.status, 200)
  return (await response.json()).length
}

const paid = await post('status', { reference, access })
assert.equal(paid.status, 200)
assert.equal(paid.data.status, 'paid')
assert.equal(paid.data.test, true)
assert.equal(paid.data.amount_minor, 50000)
assert.equal(paid.data.currency, 'NGN')
assert.equal(await receiptCount(), 1)

const badAccess = await post('status', { reference, access: randomBytes(32).toString('hex') })
assert.equal(badAccess.status, 404)
const crossOrder = await post('status', { reference: `ugo-${randomBytes(10).toString('hex')}`, access })
assert.equal(crossOrder.status, 404)

const body = JSON.stringify({ event: 'charge.success', data: { reference } })
const signature = createHmac('sha512', secret).update(body).digest('hex')
const replay = async () => fetch(`${base}/functions/v1/payments/webhook`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, body,
})
const replies = await Promise.all(Array.from({ length: 12 }, replay))
assert.ok(replies.every((reply) => reply.status === 200))
const statuses = await Promise.all(Array.from({ length: 12 }, () => post('status', { reference, access })))
assert.ok(statuses.every((result) => result.status === 200 && result.data.status === 'paid'))
assert.equal(await receiptCount(), 1)
console.log('PASS real Paystack test payment, local paid settlement, cross-order denial, signed webhook replay, concurrent status, one receipt')
