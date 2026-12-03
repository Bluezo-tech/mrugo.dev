import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import ts from 'typescript'

async function loadHandler(state) {
  const source = await readFile(resolve('supabase/functions/daily-visitors/index.ts'), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import .+\n/gm, '')
  let handler
  const db = {
    from(table) {
      assert.equal(table, 'portfolio_daily_visitor_reports')
      return {
        async insert(row) {
          if (state.report) return { error: { code: '23505' } }
          state.report = { ...row }
          return { error: null }
        },
        update(value) { this.value = value; return this },
        async eq() { Object.assign(state.report, this.value); return { error: null } },
      }
    },
  }
  const context = {
    createClient: () => db,
    Deno: { env: { get: key => ({ SUPABASE_URL: 'https://isolated.supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'isolated', REPORT_TRIGGER_SECRET: 'isolated-trigger',
      CLOUDFLARE_ANALYTICS_TOKEN: 'isolated-analytics', TELEGRAM_BOT_TOKEN: 'isolated-bot',
      TELEGRAM_CHAT_ID: 'isolated-chat' })[key] }, serve: callback => { handler = callback } },
    fetch: async url => {
      if (String(url).includes('cloudflare.com')) return Response.json({ data: { viewer: { accounts: [
        { rumPageloadEventsAdaptiveGroups: [{ count: 12, sum: { visits: 8 }, dimensions: { requestHost: 'mrugo.dev' } }] },
      ] } } })
      state.telegramCalls++
      if (state.telegramFails) return Response.json({ ok: false })
      return Response.json({ ok: true, result: { message_id: 1 } })
    },
    Response, Request, URL, Intl, Date, TextEncoder, Uint8Array, AbortSignal, crypto: webcrypto, console,
  }
  vm.runInNewContext(js, context, { filename: 'daily-visitors/index.ts' })
  return handler
}

const request = () => new Request('https://isolated.supabase.test/functions/v1/daily-visitors', {
  method: 'POST', headers: { 'x-report-secret': 'isolated-trigger' },
})

test('parallel report triggers claim the date once before sending', async () => {
  const state = { report: null, telegramCalls: 0, telegramFails: false }
  const handler = await loadHandler(state)
  const results = await Promise.all([handler(request()), handler(request()), handler(request())])
  assert.deepEqual(results.map(result => result.status), [200, 200, 200])
  assert.equal(state.telegramCalls, 1)
  assert.equal(state.report.delivery_state, 'sent')
})

test('uncertain Telegram delivery is not automatically resent', async () => {
  const state = { report: null, telegramCalls: 0, telegramFails: true }
  const handler = await loadHandler(state)
  assert.equal((await handler(request())).status, 502)
  assert.equal(state.report.delivery_state, 'delivery_unknown')
  assert.equal((await handler(request())).status, 200)
  assert.equal(state.telegramCalls, 1)
})
