import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import ts from 'typescript'
import { readLimitedBytes, readLimitedText, RequestBodyTooLarge } from '../supabase/functions/_shared/requestBody.ts'
import { visitorIdentity } from '../supabase/functions/_shared/visitorIdentity.ts'

const reference = 'ugo-0123456789abcdef0123'
const signingSecret = 'whsec_isolated_test_only'
const providerKey = 'sk_test_isolated_test_only'
const baseOrder = {
  id: 'synthetic-order', reference, access_hash: '', status: 'pending',
  kind: 'support', product_id: null, item_title: 'Support Mr Ugo',
  buyer_email: 'buyer@example.test', buyer_name: 'Test Buyer', amount_minor: 50000,
  currency: 'NGN', test_mode: true,
}

async function hmac(body, timestamp) {
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(signingSecret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  return Buffer.from(await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${body}`))).toString('hex')
}

function fakeDatabase(state) {
  return {
    storage: { from(bucket) {
      assert.equal(bucket, 'portfolio-products')
      return { async createSignedUrl(path, ttl) {
        state.signedDownloads = [...(state.signedDownloads ?? []), { path, ttl }]
        return { data: { signedUrl: 'https://isolated.supabase.test/synthetic-signed-download' }, error: null }
      } }
    } },
    async rpc(name, args) {
      if (name === 'portfolio_claim_attempt') {
        assert.equal(args.p_kind, 'payment')
        state.attempts++
        return { data: state.attempts <= 10, error: null }
      }
      assert.equal(name, 'portfolio_settle_verified_payment')
      if (args.p_reference !== state.order.reference) return { data: 'missing', error: null }
      if (state.order.status === 'paid') return { data: 'paid_existing', error: null }
      if (args.p_amount_minor !== state.order.amount_minor || args.p_currency !== state.order.currency ||
          args.p_buyer_email !== state.order.buyer_email) return { data: 'mismatch', error: null }
      state.receipts.push({ provider_reference: args.p_reference })
      state.order.status = 'paid'
      state.order.verified_at = args.p_verified_at
      return { data: 'paid_new', error: null }
    },
    from(table) {
      if (table === 'portfolio_payment_orders') {
        let updateValue = null
        let pendingOnly = false
        let lookupReference = null
        return {
          select() { return this },
          eq(column, value) {
            if (column === 'status' && value === 'pending') pendingOnly = true
            if (column === 'reference') lookupReference = value
            return this
          },
          update(value) { updateValue = value; return this },
          async insert(value) { state.insertedOrders.push(value); return { error: null } },
          async maybeSingle() {
            if (lookupReference && lookupReference !== state.order.reference) return { data: null, error: null }
            if (updateValue) {
              if (pendingOnly && state.order.status !== 'pending') return { data: null, error: null }
              Object.assign(state.order, updateValue)
              return { data: { id: state.order.id }, error: null }
            }
            return { data: { ...state.order }, error: null }
          },
        }
      }
      if (table === 'portfolio_receipts') return {
        async upsert(value) { state.receipts.push(value); return { error: null } },
      }
      if (table === 'portfolio_products') return {
        select() { return this }, eq() { return this },
        async maybeSingle() { return { data: state.product, error: null } },
      }
      if (table === 'portfolio_product_files') return {
        select() { return this }, eq() { return this },
        async maybeSingle() { return { data: { product_id: state.product.id, object_path: 'synthetic/book.pdf' }, error: null } },
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }
}

async function loadHandler(state) {
  const source = await readFile(resolve('supabase/functions/payments/index.ts'), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import .+\n/gm, '')
  let handler
  const env = new Map([
    ['SUPABASE_URL', 'https://isolated.supabase.test'],
    ['SUPABASE_SERVICE_ROLE_KEY', 'isolated-service-key'],
    ['PAYSTACK_SECRET_KEY', providerKey],
    ['PAYSTACK_WEBHOOK_SECRET', signingSecret],
  ])
  const context = {
    createClient: () => fakeDatabase(state),
    notifyTelegram: async () => { state.notifications++ },
    readLimitedBytes, readLimitedText, RequestBodyTooLarge, visitorIdentity,
    Deno: { env: { get: (key) => env.get(key) }, serve: (callback) => { handler = callback } },
    EdgeRuntime: { waitUntil: (promise) => state.background.push(promise) },
    fetch: async (url, options) => {
      state.providerCalls++
      if (String(url).endsWith('/transaction/initialize')) {
        const request = JSON.parse(options.body)
        state.initializeRequests.push(request)
        return Response.json({ status: true, data: {
          reference: request.reference, authorization_url: state.checkoutUrl || 'https://checkout.paystack.com/isolated-test',
        } })
      }
      if (!String(url).includes('/transaction/verify/')) throw new Error('Unexpected provider call')
      return Response.json({ status: true, data: {
        status: state.providerStatus ?? 'success', reference, amount: state.providerAmount,
        currency: 'NGN', customer: { email: 'buyer@example.test' }, paid_at: '2026-12-03T08:00:00Z',
      } })
    },
    TextEncoder, TextDecoder, Uint8Array, URL, Response, Request, AbortSignal,
    crypto: webcrypto, Date, console,
  }
  vm.runInNewContext(js, context, { filename: 'payments/index.ts' })
  assert.equal(typeof handler, 'function')
  return handler
}

function state() {
  return { order: { ...baseOrder }, providerAmount: baseOrder.amount_minor,
    attempts: 0,
    product: { id: '12345678-1234-1234-1234-123456789abc', kind: 'ebook', title: 'Synthetic Book', price_minor: 250000, currency: 'NGN', published: true },
    receipts: [], insertedOrders: [], initializeRequests: [], notifications: 0, providerCalls: 0, background: [] }
}

async function webhook(handler, body, signature) {
  return handler(new Request('https://isolated.supabase.test/functions/v1/payments/webhook', {
    method: 'POST', headers: { 'paystack-signature': signature }, body,
  }))
}

test('forged and expired Paystack webhooks are rejected before verification', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const body = JSON.stringify({ event: 'charge.success', data: { reference } })
  const now = Math.floor(Date.now() / 1000)
  assert.equal((await webhook(handler, body, `t=${now},v1=whk_test:${'0'.repeat(128)}`)).status, 401)
  const old = now - 3600
  assert.equal((await webhook(handler, body, `t=${old},v1=whk_test:${await hmac(body, old)}`)).status, 401)
  assert.equal(data.providerCalls, 0)
  assert.equal(data.receipts.length, 0)
})

test('signed webhook with mismatched provider amount cannot settle an order', async () => {
  const data = state()
  data.providerAmount = 1
  const handler = await loadHandler(data)
  const body = JSON.stringify({ event: 'charge.success', data: { reference } })
  const now = Math.floor(Date.now() / 1000)
  const response = await webhook(handler, body, `t=${now},v1=whk_test:${await hmac(body, now)}`)
  assert.equal(response.status, 400)
  assert.equal(data.order.status, 'pending')
  assert.equal(data.receipts.length, 0)
})

test('a valid payment settles once when the signed webhook is repeated', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const body = JSON.stringify({ event: 'charge.success', data: { reference } })
  const now = Math.floor(Date.now() / 1000)
  const signature = `t=${now},v1=whk_test:${await hmac(body, now)}`
  assert.equal((await webhook(handler, body, signature)).status, 200)
  await Promise.all(data.background)
  assert.equal(data.order.status, 'paid')
  assert.equal(data.receipts.length, 1)
  assert.equal(data.notifications, 1)
  assert.equal((await webhook(handler, body, signature)).status, 200)
  assert.equal(data.receipts.length, 1)
  assert.equal(data.notifications, 1)
})

test('oversized webhook is rejected before signature or provider access', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const response = await webhook(handler, 'x'.repeat(50001), 'invalid')
  assert.equal(response.status, 413)
  assert.equal(data.providerCalls, 0)
})

test('signed JSON primitives in a webhook return 400 without provider access', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const now = Math.floor(Date.now() / 1000)
  for (const body of ['null', '[]']) {
    const response = await webhook(handler, body, `t=${now},v1=whk_test:${await hmac(body, now)}`)
    assert.equal(response.status, 400)
  }
  assert.equal(data.providerCalls, 0)
})

test('invalid status access and non-object JSON return controlled errors', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const url = 'https://isolated.supabase.test/functions/v1/payments/status'
  const headers = { origin: 'https://mrugo.dev', 'content-type': 'application/json' }
  const invalidAccess = await handler(new Request(url, { method: 'POST', headers, body: JSON.stringify({ reference, access: '0'.repeat(64) }) }))
  assert.equal(invalidAccess.status, 404)
  const primitive = await handler(new Request(url, { method: 'POST', headers, body: 'null' }))
  assert.equal(primitive.status, 400)
  assert.equal(data.providerCalls, 0)
})

test('product checkout ignores a client-supplied lower price', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const response = await handler(new Request('https://isolated.supabase.test/functions/v1/payments/initialize', {
    method: 'POST', headers: { origin: 'https://mrugo.dev', 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'ebook', product_id: data.product.id, amount: 1,
      currency: 'USD', email: 'buyer@example.test', name: 'Test Buyer', website: '' }),
  }))
  assert.equal(response.status, 200)
  assert.equal(data.insertedOrders.length, 1)
  assert.equal(data.insertedOrders[0].amount_minor, 250000)
  assert.equal(data.insertedOrders[0].currency, 'NGN')
  assert.equal(data.initializeRequests[0].amount, 250000)
  assert.equal(data.initializeRequests[0].currency, 'NGN')
})

test('checkout rejects a lookalike Paystack host', async () => {
  const data = state()
  data.checkoutUrl = 'https://checkout.paystack.com.evil.example/steal'
  const handler = await loadHandler(data)
  const response = await handler(new Request('https://isolated.supabase.test/functions/v1/payments/initialize', {
    method: 'POST', headers: { origin: 'https://mrugo.dev', 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'support', amount: 500, currency: 'NGN', email: 'buyer@example.test' }),
  }))
  assert.equal(response.status, 503)
})

test('failed, abandoned and delayed provider payments create no receipt; later success settles once', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const body = JSON.stringify({ event: 'charge.success', data: { reference } })
  const now = Math.floor(Date.now() / 1000)
  const signature = `t=${now},v1=whk_test:${await hmac(body, now)}`
  for (const status of ['failed', 'abandoned', 'pending', 'processing', 'ongoing']) {
    data.providerStatus = status
    assert.equal((await webhook(handler, body, signature)).status, 200)
    assert.equal(data.order.status, 'pending')
    assert.equal(data.receipts.length, 0)
    assert.equal(data.notifications, 0)
  }
  data.providerStatus = 'success'
  assert.equal((await webhook(handler, body, signature)).status, 200)
  await Promise.all(data.background)
  assert.equal(data.receipts.length, 1)
  assert.equal(data.notifications, 1)
})

test('download rejects unpaid orders and incorrect bearer tokens', async () => {
  const data = state()
  const access = 'a'.repeat(64)
  data.order.access_hash = Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(access))).toString('hex')
  data.order.kind = 'ebook'
  data.order.product_id = data.product.id
  const handler = await loadHandler(data)
  const request = (token) => handler(new Request('https://isolated.supabase.test/functions/v1/payments/download', {
    method: 'POST', headers: { origin: 'https://mrugo.dev', 'content-type': 'application/json' },
    body: JSON.stringify({ reference, access: token }),
  }))
  assert.equal((await request(access)).status, 403)
  data.order.status = 'paid'
  assert.equal((await request('b'.repeat(64))).status, 403)
  assert.equal(data.signedDownloads, undefined)
  assert.equal((await request(access)).status, 200)
  assert.deepEqual(data.signedDownloads, [{ path: 'synthetic/book.pdf', ttl: 60 }])
  assert.equal(data.providerCalls, 0)
})
