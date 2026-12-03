import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
const base = process.env.LOCAL_SUPABASE_URL
assert.match(base ?? '', /^http:\/\/(127\.0\.0\.1|localhost):54321$/)
const key = process.env.LOCAL_SUPABASE_ANON_KEY
assert.ok(key)
const origin = 'http://localhost:5173'
const headers = { 'content-type': 'application/json', apikey: key, Authorization: `Bearer ${key}`, Origin: origin }
const post = async (action, body) => {
  const response = await fetch(`${base}/functions/v1/payments/${action}`, { method: 'POST', headers, body: JSON.stringify(body) })
  return { status: response.status, data: await response.json() }
}
const email = `security-audit-${randomUUID()}@example.com`
const init = await post('initialize', { kind: 'support', amount: 500, currency: 'NGN', email, name: 'Synthetic Security Audit', website: '' })
assert.equal(init.status, 200, `Paystack initialize returned ${init.status}: ${JSON.stringify(init.data)}`)
const { reference, access, checkout_url: checkoutUrl } = init.data
assert.match(reference, /^ugo-[0-9a-f]{20}$/)
assert.match(access, /^[0-9a-f]{64}$/)
const checkout = new URL(checkoutUrl)
assert.equal(checkout.protocol, 'https:')
assert.equal(checkout.hostname, 'checkout.paystack.com')
const pending = await post('status', { reference, access })
assert.equal(pending.status, 200)
assert.equal(pending.data.status, 'pending')
const output = path.join(process.env.TEMP, 'portfolio-security-checkout.local')
writeFileSync(output, JSON.stringify({ reference, access, checkoutUrl, email }), { mode: 0o600 })
console.log('PASS Paystack test-mode initialization, trusted hosted checkout URL, and pending verification; synthetic order saved locally')
