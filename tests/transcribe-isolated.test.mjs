import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import ts from 'typescript'
import { readLimitedBytes, RequestBodyTooLarge } from '../supabase/functions/_shared/requestBody.ts'
import { visitorIdentity } from '../supabase/functions/_shared/visitorIdentity.ts'

async function loadHandler(state) {
  const source = await readFile(resolve('supabase/functions/bluezo-transcribe/index.ts'), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import .+\n/gm, '')
  let handler
  vm.runInNewContext(js, {
    readLimitedBytes, RequestBodyTooLarge, visitorIdentity,
    createClient: () => ({ async rpc(name, args) {
      assert.equal(name, 'portfolio_claim_attempt')
      assert.equal(args.p_kind, 'transcribe')
      state.claims++
      return { data: state.allowed, error: state.failClaim ? new Error('claim failed') : null }
    } }),
    Deno: { env: { get: key => ({ GROQ_API_KEY: 'isolated-groq', SUPABASE_URL: 'https://isolated.supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'isolated-service' })[key] }, serve: callback => { handler = callback } },
    fetch: async () => { state.providerCalls++; return Response.json({ text: 'Synthetic transcription' }) },
    Response, Request, URL, Blob, FormData, Uint8Array, TextEncoder, AbortSignal, crypto: webcrypto, console,
  }, { filename: 'bluezo-transcribe/index.ts' })
  return handler
}

const request = () => new Request('https://isolated.supabase.test/functions/v1/bluezo-transcribe', {
  method: 'POST', headers: { origin: 'https://mrugo.dev', 'content-type': 'audio/webm' }, body: new Uint8Array([1, 2, 3]),
})

test('transcription claim failure and limit stop the provider call', async () => {
  const state = { claims: 0, providerCalls: 0, allowed: false, failClaim: false }
  const handler = await loadHandler(state)
  assert.equal((await handler(request())).status, 429)
  state.failClaim = true
  assert.equal((await handler(request())).status, 503)
  assert.equal(state.claims, 2)
  assert.equal(state.providerCalls, 0)
})

test('valid audio is claimed before transcription', async () => {
  const state = { claims: 0, providerCalls: 0, allowed: true, failClaim: false }
  const handler = await loadHandler(state)
  const response = await handler(request())
  assert.equal(response.status, 200)
  assert.equal((await response.json()).text, 'Synthetic transcription')
  assert.equal(state.claims, 1)
  assert.equal(state.providerCalls, 1)
})
