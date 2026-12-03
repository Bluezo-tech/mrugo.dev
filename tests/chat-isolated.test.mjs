import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import ts from 'typescript'
import { readLimitedText, RequestBodyTooLarge } from '../supabase/functions/_shared/requestBody.ts'
import { visitorIdentity } from '../supabase/functions/_shared/visitorIdentity.ts'

const sessionId = '12345678-1234-1234-1234-123456789abc'

async function loadHandler(state) {
  const source = await readFile(resolve('supabase/functions/bluezo-chat/index.ts'), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import .+\n/gm, '')
  let handler
  const context = {
    siteKnowledge: 'Synthetic portfolio knowledge', readLimitedText, RequestBodyTooLarge, visitorIdentity,
    createClient: () => ({
      async rpc(name, args) {
        assert.equal(name, 'portfolio_claim_attempt')
        assert.equal(args.p_kind, 'chat')
        state.attempts++
        return { data: state.count < 60, error: state.attemptError ? new Error('synthetic claim failure') : null }
      },
      from(table) {
      if (table === 'portfolio_chat_messages') return {
        async insert(rows) { state.messages.push(...rows); return { error: null } },
      }
      throw new Error(`Unexpected table ${table}`)
    } }),
    Deno: { env: { get: (key) => ({ SUPABASE_URL: 'https://isolated.supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'isolated-service-key', GEMINI_API_KEY: 'isolated-gemini-key' })[key] },
      serve: (callback) => { handler = callback } },
    fetch: async () => {
      state.modelCalls++
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reply: 'Yes, Ugo builds websites.' }) }] } }] })
    },
    TextEncoder, URL, Response, Request, AbortSignal, crypto: webcrypto, Date, console,
  }
  vm.runInNewContext(js, context, { filename: 'bluezo-chat/index.ts' })
  assert.equal(typeof handler, 'function')
  return handler
}

const state = () => ({ count: 0, attemptError: false, attempts: 0, modelCalls: 0, messages: [] })
const request = (body, origin = 'https://mrugo.dev') => new Request('https://isolated.supabase.test/functions/v1/bluezo-chat', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body,
})

test('rejects unauthorized origin, oversize body and non-object JSON before model call', async () => {
  const data = state()
  const handler = await loadHandler(data)
  assert.equal((await handler(request('{}', 'https://untrusted.example'))).status, 403)
  assert.equal((await handler(request('x'.repeat(16001)))).status, 413)
  assert.equal((await handler(request('null'))).status, 400)
  assert.equal(data.modelCalls, 0)
})

test('failed rate-limit accounting stops the expensive model call', async () => {
  const data = state()
  data.attemptError = true
  const handler = await loadHandler(data)
  const response = await handler(request(JSON.stringify({ sessionId, message: 'Can Ugo build a website?' })))
  assert.equal(response.status, 503)
  assert.equal(data.attempts, 1)
  assert.equal(data.modelCalls, 0)
})

test('rate limit rejects the 61st request in an hour', async () => {
  const data = state()
  data.count = 60
  const handler = await loadHandler(data)
  const response = await handler(request(JSON.stringify({ sessionId, message: 'Hello' })))
  assert.equal(response.status, 429)
  assert.equal(data.attempts, 1)
  assert.equal(data.modelCalls, 0)
})

test('valid request calls the model and stores both turns', async () => {
  const data = state()
  const handler = await loadHandler(data)
  const response = await handler(request(JSON.stringify({ sessionId, message: 'Can Ugo build a website?' })))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).reply, 'Yes, Ugo builds websites.')
  assert.equal(data.attempts, 1)
  assert.equal(data.modelCalls, 1)
  assert.deepEqual(data.messages.map(row => row.role), ['visitor', 'assistant'])
})
