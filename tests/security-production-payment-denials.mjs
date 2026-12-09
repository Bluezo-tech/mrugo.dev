// Bounded read-only production rejection probes. Never initializes a checkout.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

const config = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
  .filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).trim()] }))
const base = config.VITE_SUPABASE_URL
const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
assert.match(base ?? '', /^https:\/\/[a-z0-9]+\.supabase\.co$/)
assert.ok(key)
const reference = `ugo-${randomBytes(10).toString('hex')}`
const access = randomBytes(32).toString('hex')
const root = `${base}/functions/v1/payments`
async function post(path, body, origin = 'https://mrugo.dev') {
  const response = await fetch(`${root}/${path}`, {
    method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, origin, 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  })
  return response.status
}
const results = {
  forgedDownload: await post('download', { reference, access }),
  nonexistentStatus: await post('status', { reference, access }),
  foreignOrigin: await post('download', { reference, access }, 'https://invalid.example'),
}
const unsigned = await fetch(`${root}/webhook`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ event: 'charge.success', data: { reference } }), signal: AbortSignal.timeout(15000),
})
results.unsignedWebhook = unsigned.status
assert.deepEqual(results, { forgedDownload: 403, nonexistentStatus: 404, foreignOrigin: 403, unsignedWebhook: 401 })
console.log(JSON.stringify({ passed: true, statuses: results }))
