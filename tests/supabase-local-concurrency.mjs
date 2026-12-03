import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.LOCAL_SUPABASE_URL
assert.match(url ?? '', /^http:\/\/(127\.0\.0\.1|localhost):54321$/)
const service = createClient(url, process.env.LOCAL_SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
const anon = createClient(url, process.env.LOCAL_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const hash = createHash('sha256').update(randomUUID()).digest('hex')
const denied = await anon.rpc('portfolio_claim_attempt', { p_kind: 'inquiry', p_hash: hash })
assert.ok(denied.error, 'anonymous cannot call attempt RPC')
const attempts = await Promise.all(Array.from({ length: 24 }, () => service.rpc('portfolio_claim_attempt', { p_kind: 'inquiry', p_hash: hash })))
for (const attempt of attempts) assert.ifError(attempt.error)
assert.equal(attempts.filter((attempt) => attempt.data === true).length, 5)
assert.equal(attempts.filter((attempt) => attempt.data === false).length, 19)

const reference = `ugo-${randomUUID().replaceAll('-', '').slice(0, 20)}`
const order = {
  reference, access_hash: createHash('sha256').update(randomUUID()).digest('hex'),
  kind: 'support', item_title: 'Synthetic support', buyer_email: 'security@example.invalid',
  buyer_name: 'Synthetic Buyer', amount_minor: 50000, currency: 'NGN', test_mode: true,
}
const { error: insertError } = await service.from('portfolio_payment_orders').insert(order)
assert.ifError(insertError)
try {
  const values = { p_reference: reference, p_amount_minor: 50000, p_currency: 'NGN',
    p_buyer_email: order.buyer_email, p_verified_at: new Date().toISOString() }
  const anonResult = await anon.rpc('portfolio_settle_verified_payment', values)
  assert.ok(anonResult.error, 'anonymous cannot settle payment')
  const mismatch = await service.rpc('portfolio_settle_verified_payment', { ...values, p_amount_minor: 1 })
  assert.ifError(mismatch.error)
  assert.equal(mismatch.data, 'mismatch')
  const settlements = await Promise.all(Array.from({ length: 16 }, () => service.rpc('portfolio_settle_verified_payment', values)))
  for (const settlement of settlements) assert.ifError(settlement.error)
  assert.equal(settlements.filter((settlement) => settlement.data === 'paid_new').length, 1)
  assert.equal(settlements.filter((settlement) => settlement.data === 'paid_existing').length, 15)
  const { data: receipts, error: receiptError } = await service.from('portfolio_receipts').select('status,amount_minor').eq('provider_reference', reference)
  assert.ifError(receiptError)
  assert.equal(receipts.length, 1)
  assert.equal(receipts[0].status, 'paid')
  assert.equal(receipts[0].amount_minor, 50000)
  const { data: paidOrder, error: orderError } = await service.from('portfolio_payment_orders').select('status').eq('reference', reference).single()
  assert.ifError(orderError)
  assert.equal(paidOrder.status, 'paid')
  console.log('PASS local Supabase RPC: 5/24 atomic attempts, 1/16 new settlements, one paid receipt, anonymous RPC denial')
} finally {
  await service.from('portfolio_receipts').delete().eq('provider_reference', reference)
  await service.from('portfolio_payment_orders').delete().eq('reference', reference)
  await service.from('portfolio_submission_attempts').delete().eq('visitor_hash', hash)
}
