import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('Pages and Vercel enforce the same script policy and allow only built JSON-LD hashes', () => {
  const pages = readFileSync('public/_headers', 'utf8').match(/^  Content-Security-Policy: (.+)$/m)?.[1].trim()
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers
    .find(header => header.key === 'Content-Security-Policy')?.value
  assert.equal(pages, vercel)
  assert.ok(pages.includes("script-src 'self'"))
  assert.ok(pages.includes("script-src 'self' https://static.cloudflareinsights.com "))
  assert.ok(!pages.includes("script-src 'self' 'unsafe-inline'"))
  assert.ok(pages.includes("frame-ancestors 'self'"))
  assert.ok(!pages.includes("frame-ancestors 'none'"))
  assert.ok(readFileSync('public/_headers', 'utf8').includes('X-Frame-Options: SAMEORIGIN'))
  const source = readFileSync('index.html', 'utf8')
  for (const html of [source.replace('"url":"PUBLIC_PERSON_URL",', ''),
    source.replace('PUBLIC_PERSON_URL', 'https://mrugo.dev/')]) {
    for (const [, body] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
      if (!body.trim()) continue
      const hash = createHash('sha256').update(body).digest('base64')
      assert.ok(pages.includes(`'sha256-${hash}'`), `missing JSON-LD hash ${hash}`)
    }
  }
})
