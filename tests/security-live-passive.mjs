// Bounded read-only checks for the deployed public site. No login, forms, or active payloads.
import assert from 'node:assert/strict'

const base = 'https://mrugo.dev'
const paths = ['/', '/admin', '/payment/return']
const findings = []
for (const path of paths) {
  const response = await fetch(base + path, { method: 'HEAD', signal: AbortSignal.timeout(12000) })
  assert.equal(response.status, 200, `${path} should be available`)
  const h = response.headers
  assert.match(h.get('strict-transport-security') ?? '', /max-age=\d+/i, `${path} HSTS`)
  assert.match(h.get('content-security-policy') ?? '', /default-src 'self'/i, `${path} CSP`)
  assert.match(h.get('x-content-type-options') ?? '', /nosniff/i, `${path} MIME protection`)
  assert.match(h.get('referrer-policy') ?? '', /strict-origin-when-cross-origin/i, `${path} referrer policy`)
  findings.push({ path, status: response.status, headers: 'passed' })
}

// These paths must never return raw source/configuration. SPA fallback HTML is acceptable.
for (const path of ['/.env', '/.git/HEAD', '/supabase/config.toml', '/package.json']) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(12000) })
  const contentType = response.headers.get('content-type') ?? ''
  const body = (await response.text()).slice(0, 100000)
  assert.ok(!/sk_(?:live|test)_[a-z0-9]{10,}/i.test(body), `${path} exposed payment key`)
  assert.ok(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(body), `${path} exposed private key`)
  assert.ok(!(path === '/.git/HEAD' && /^ref: refs\/heads\//m.test(body)), `${path} exposed Git metadata`)
  assert.ok(!(path === '/package.json' && contentType.includes('application/json') && /"dependencies"/.test(body)), `${path} exposed package manifest`)
  assert.ok(!(path === '/supabase/config.toml' && /^project_id\s*=/m.test(body)), `${path} exposed Supabase config`)
  findings.push({ path, status: response.status, rawSensitiveFile: false })
}
console.log(JSON.stringify({ scope: 'Passive public responses only; not an active or authenticated penetration test.', findings }))
