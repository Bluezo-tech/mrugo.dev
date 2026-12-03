import assert from 'node:assert/strict'
import test from 'node:test'
import { visitorIdentity } from '../supabase/functions/_shared/visitorIdentity.ts'

test('uses the final forwarded hop and ignores a client supplied Cloudflare header', () => {
  const request = new Request('https://example.test', { headers: {
    'x-forwarded-for': '203.0.113.1, 198.51.100.4',
    'cf-connecting-ip': '192.0.2.77',
  } })
  assert.equal(visitorIdentity(request, 'buyer@example.test'), 'ip:198.51.100.4')
})

test('invalid or absent forwarded addresses use the scoped fallback', () => {
  const request = new Request('https://example.test', { headers: {
    'x-forwarded-for': '203.0.113.1, attacker', 'cf-connecting-ip': '192.0.2.77',
  } })
  assert.equal(visitorIdentity(request, 'buyer@example.test'), 'fallback:buyer@example.test')
  assert.equal(visitorIdentity(new Request('https://example.test'), 'unknown'), 'fallback:unknown')
})
