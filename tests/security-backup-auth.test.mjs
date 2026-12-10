import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { backupHeaders, backupFetch } from '../scripts/backup-auth.mjs'

test('modern Supabase secret key is never sent as a bearer token', async () => {
  const key = 'sb_secret_synthetic_only'
  assert.deepEqual(backupHeaders(key), { apikey: key })
  let observed
  const wrapped = backupFetch(key, async (_input, init) => {
    observed = new Headers(init.headers)
    return new Response(null, { status: 204 })
  })
  await wrapped('https://example.invalid/storage/v1/bucket', {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  assert.equal(observed.get('apikey'), key)
  assert.equal(observed.has('authorization'), false)
})

test('legacy service role JWT retains bearer authorization', async () => {
  const key = 'eyJ.synthetic.legacy'
  assert.deepEqual(backupHeaders(key), { apikey: key, Authorization: `Bearer ${key}` })
  let observed
  const wrapped = backupFetch(key, async (_input, init) => {
    observed = new Headers(init.headers)
    return new Response(null, { status: 204 })
  })
  await wrapped('https://example.invalid/storage/v1/bucket', {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  assert.equal(observed.get('authorization'), `Bearer ${key}`)
})

test('Storage SDK listBuckets sends modern key only in apikey', async () => {
  const key = 'sb_secret_synthetic_only'
  let observed
  const client = createClient('https://example.supabase.co', key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: backupFetch(key, async (_input, init) => {
      observed = new Headers(init.headers)
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
    }) },
  })
  const result = await client.storage.listBuckets()
  assert.equal(result.error, null)
  assert.equal(observed.get('apikey'), key)
  assert.equal(observed.has('authorization'), false)
})
