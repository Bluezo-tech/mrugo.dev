// One-use, loopback-only OTP form for a controlled production ordinary-user RLS probe.
// No token, code, row body, or private identifier is written to disk or stdout.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const email = process.env.TEST_AUTH_EMAIL
assert.match(email ?? '', /^[^\s@]+@[^\s@]+\.[^\s@]+$/)
const config = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
  .filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).trim()] }))
const base = config.VITE_SUPABASE_URL
const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
assert.match(base ?? '', /^https:\/\/[a-z0-9]+\.supabase\.co$/)
assert.ok(key)

const tables = ['portfolio_inquiries', 'portfolio_payment_orders', 'portfolio_receipts',
  'portfolio_product_files', 'portfolio_chat_messages', 'portfolio_submission_attempts']
const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end('<!doctype html><title>Ordinary account security check</title><form method="post" action="/verify"><label>One-time code <input name="code" autocomplete="one-time-code" required pattern="[0-9]{6,8}"></label><button>Verify access</button></form>')
    return
  }
  if (req.method !== 'POST' || req.url !== '/verify') { res.writeHead(404); res.end(); return }
  try {
    let body = ''
    for await (const chunk of req) {
      body += chunk.toString('utf8')
      if (body.length > 1000) throw new Error('Invalid request')
    }
    const code = new URLSearchParams(body).get('code')
    assert.match(code ?? '', /^\d{6,8}$/)
    const verified = await fetch(`${base}/auth/v1/verify`, {
      method: 'POST', headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ email, token: code, type: 'email' }), signal: AbortSignal.timeout(15000),
    })
    if (!verified.ok) throw new Error(`Auth verification returned ${verified.status}`)
    const auth = await verified.json()
    assert.ok(auth.access_token)
    const headers = { apikey: key, Authorization: `Bearer ${auth.access_token}` }
    const admin = await fetch(`${base}/rest/v1/rpc/portfolio_is_admin`, {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
      body: '{}', signal: AbortSignal.timeout(15000),
    })
    const adminValue = admin.ok ? await admin.json() : null
    const results = []
    for (const table of tables) {
      const response = await fetch(`${base}/rest/v1/${table}?select=*&limit=1`, {
        headers, signal: AbortSignal.timeout(15000),
      })
      const rows = response.ok ? await response.json() : null
      results.push({ table, status: response.status, denied: !response.ok || (Array.isArray(rows) && rows.length === 0) })
    }
    const passed = admin.status === 200 && adminValue === false && results.every(r => r.denied)
    const output = { passed, adminRpcStatus: admin.status, adminAllowed: adminValue === true, tables: results }
    console.log(JSON.stringify(output))
    res.writeHead(passed ? 200 : 500, { 'content-type': 'text/plain', 'cache-control': 'no-store' })
    res.end(passed ? 'PASS: ordinary account denied by admin RPC and private tables' : 'FAIL: inspect terminal summary')
  } catch (error) {
    console.error(`Probe failed: ${error.message}`)
    res.writeHead(500, { 'content-type': 'text/plain', 'cache-control': 'no-store' })
    res.end('Probe failed; no access verdict')
  } finally {
    server.close()
  }
})
server.listen(47859, '127.0.0.1', () => console.log('READY: loopback OTP probe'))
