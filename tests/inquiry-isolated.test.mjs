import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import ts from 'typescript'
import { readLimitedText, RequestBodyTooLarge } from '../supabase/functions/_shared/requestBody.ts'
import { visitorIdentity } from '../supabase/functions/_shared/visitorIdentity.ts'

const validForm = { source: 'contact', name: 'Test Visitor', email: 'visitor@example.test',
  message: 'Synthetic enquiry', subject: 'Hello', preferred_contact: ['Email'], website: '' }

async function loadHandler(state) {
  const source = await readFile(resolve('supabase/functions/submit-inquiry/index.ts'), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import .+\n/gm, '')
  let handler
  const context = {
    readLimitedText, RequestBodyTooLarge, visitorIdentity,
    createClient: () => ({
      async rpc(name, args) {
        assert.equal(name, 'portfolio_claim_attempt')
        assert.equal(args.p_kind, 'inquiry')
        state.attempts++
        return { data: state.count < 5, error: state.attemptError ? new Error('synthetic claim failure') : null }
      },
      from(table) {
      if (table === 'portfolio_inquiries') return {
        insert(value) { state.saved.push(value); return this }, select() { return this },
        async single() { return { data: { id: 'synthetic-inquiry' }, error: null } },
      }
      throw new Error(`Unexpected table ${table}`)
    } }),
    notifyTelegram: async () => { state.telegramAlerts++ },
    acknowledgeInquiry: async () => { state.acknowledgements++ },
    Deno: { env: { get: (key) => ({ SUPABASE_URL: 'https://isolated.supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'isolated-service-key' })[key] },
      serve: (callback) => { handler = callback } },
    EdgeRuntime: { waitUntil: (promise) => state.background.push(promise) },
    TextEncoder, URL, Response, Request, crypto: webcrypto, Date, console,
  }
  vm.runInNewContext(js, context, { filename: 'submit-inquiry/index.ts' })
  assert.equal(typeof handler, 'function')
  return handler
}

const state = () => ({ count: 0, attemptError: false, attempts: 0, saved: [],
  telegramAlerts: 0, acknowledgements: 0, background: [] })
const request = (body, origin = 'https://mrugo.dev') => new Request('https://isolated.supabase.test/functions/v1/submit-inquiry', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body,
})

test('invalid origin, oversized body, and invalid form do not save or notify', async () => {
  const data = state()
  const handler = await loadHandler(data)
  assert.equal((await handler(request('{}', 'https://untrusted.example'))).status, 403)
  assert.equal((await handler(request('x'.repeat(20001)))).status, 413)
  assert.equal((await handler(request(JSON.stringify({ ...validForm, email: 'bad' })))).status, 400)
  assert.equal(data.saved.length, 0)
  assert.equal(data.telegramAlerts, 0)
})

test('rate limit and failed attempt accounting stop a submission', async () => {
  const data = state()
  data.count = 5
  const handler = await loadHandler(data)
  assert.equal((await handler(request(JSON.stringify(validForm)))).status, 429)
  data.count = 0
  data.attemptError = true
  assert.equal((await handler(request(JSON.stringify(validForm)))).status, 503)
  assert.equal(data.saved.length, 0)
})

test('valid synthetic enquiry is saved before private notifications', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const response = await handler(request(JSON.stringify(validForm)))
  await Promise.all(data.background)
  assert.equal(response.status, 200)
  assert.equal(data.saved.length, 1)
  assert.equal(data.saved[0].email, 'visitor@example.test')
  assert.equal(data.telegramAlerts, 1)
  assert.equal(data.acknowledgements, 1)
})
