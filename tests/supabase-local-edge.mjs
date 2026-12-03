import assert from 'node:assert/strict'
const base = process.env.LOCAL_SUPABASE_URL
assert.match(base ?? '', /^http:\/\/(127\.0\.0\.1|localhost):54321$/)
const key = process.env.LOCAL_SUPABASE_ANON_KEY
const cases = [
  ['submit-inquiry', '', 'GET', undefined, 405],
  ['submit-inquiry', '', 'POST', '{', 400],
  ['submit-inquiry', '', 'POST', 'x'.repeat(21000), 413],
  ['payments', '/initialize', 'GET', undefined, 405],
  ['payments', '/initialize', 'POST', '{', 503],
  ['payments', '/initialize', 'POST', 'x'.repeat(13000), 503],
  ['payments', '/webhook', 'POST', '{}', 401],
  ['bluezo-chat', '', 'POST', '{', 503],
  ['bluezo-transcribe', '', 'POST', '', 503],
]
for (const [name, path, method, body, expected] of cases) {
  const response = await fetch(`${base}/functions/v1/${name}${path}`, {
    method, headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json', Origin: 'http://localhost:5173' }, body,
  })
  assert.equal(response.status, expected, `${name}${path} ${method}: ${response.status} ${await response.text()}`)
}
console.log(`PASS ${cases.length} live local Edge Function method, payload, and unsigned webhook checks`)
