// Bounded, synthetic HTTP drill against the isolated local Supabase gateway.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

const base = process.env.LOCAL_SUPABASE_URL
const key = process.env.LOCAL_SUPABASE_SERVICE_KEY
assert.match(base ?? '', /^http:\/\/(?:127\.0\.0\.1|localhost):54321$/)
assert.ok(key, 'Local service key required')

const hash = randomBytes(32).toString('hex')
const results = []
const durations = []
let next = 0
await Promise.all(Array.from({ length: 12 }, async () => {
  while (next++ < 120) {
    const started = performance.now()
    const response = await fetch(`${base}/rest/v1/rpc/portfolio_claim_attempt`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_kind: 'inquiry', p_hash: hash }),
      signal: AbortSignal.timeout(10000),
    })
    durations.push(performance.now() - started)
    assert.equal(response.status, 200, `local gateway returned ${response.status}`)
    results.push(await response.json())
  }
}))
assert.equal(results.filter(Boolean).length, 5)
assert.equal(results.filter(value => value === false).length, 115)
durations.sort((a, b) => a - b)
console.log(JSON.stringify({ requests: 120, workers: 12, admitted: 5, denied: 115,
  p95Ms: Math.round(durations[Math.ceil(durations.length * .95) - 1]),
  scope: 'Isolated local REST gateway and SQL RPC only; not production throughput.' }))
