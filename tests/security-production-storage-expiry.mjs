// One-use, loopback-only production Storage expiry probe for the named synthetic PDF.
// The OTP, JWT and signed URL stay in memory and are never printed.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const email = process.env.TEST_AUTH_EMAIL
assert.equal(email, 'bluezotech@gmail.com')
const config = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
  .filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).trim()] }))
const base = config.VITE_SUPABASE_URL
const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
assert.match(base ?? '', /^https:\/\/[a-z0-9]+\.supabase\.co$/)
assert.ok(key)
const objectPath = 'mrugo-security-expiry-test.pdf'
const expected = createHash('sha256').update(readFileSync(join(tmpdir(), objectPath))).digest('hex')
const client = createClient(base, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end('<!doctype html><title>Private Storage expiry test</title><form method="post" action="/verify"><label>Admin one-time code <input name="code" autocomplete="one-time-code" required pattern="[0-9]{8}"></label><button>Verify short-lived link</button></form>')
    return
  }
  if (req.method !== 'POST' || req.url !== '/verify') { res.writeHead(404); res.end(); return }
  let authenticated = false
  try {
    let body = ''
    for await (const chunk of req) { body += chunk.toString('utf8'); if (body.length > 1000) throw new Error('Invalid request') }
    const token = new URLSearchParams(body).get('code')
    assert.match(token ?? '', /^\d{8}$/)
    const { data: auth, error: authError } = await client.auth.verifyOtp({ email, token, type: 'email' })
    if (authError || !auth.session) throw new Error('OTP verification failed')
    authenticated = true
    const bucket = client.storage.from('portfolio-products')
    const { data: signed, error: signError } = await bucket.createSignedUrl(objectPath, 2)
    if (signError || !signed?.signedUrl) throw new Error('Signed URL creation failed')
    const before = await fetch(signed.signedUrl, { signal: AbortSignal.timeout(15000) })
    if (before.status !== 200) throw new Error(`Initial download returned ${before.status}`)
    const digest = createHash('sha256').update(Buffer.from(await before.arrayBuffer())).digest('hex')
    assert.equal(digest, expected, 'Synthetic file digest mismatch')
    await new Promise(resolve => setTimeout(resolve, 3500))
    const after = await fetch(signed.signedUrl, { signal: AbortSignal.timeout(15000) })
    if (![400, 401, 403].includes(after.status)) throw new Error(`Expired download returned ${after.status}`)
    console.log(JSON.stringify({ passed: true, before: before.status, after: after.status, digestMatched: true }))
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
    res.end('PASS: synthetic private file downloaded before expiry and was denied afterward')
  } catch (error) {
    console.error(`Probe failed: ${error.message}`)
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
    res.end('Probe failed; no expiry verdict')
  } finally {
    if (authenticated) {
      const { error } = await client.storage.from('portfolio-products').remove([objectPath])
      console.log(JSON.stringify({ syntheticCleanup: error ? 'failed' : 'completed' }))
    }
    server.close()
  }
})
server.listen(47860, '127.0.0.1', () => console.log('READY: loopback Storage expiry probe'))
