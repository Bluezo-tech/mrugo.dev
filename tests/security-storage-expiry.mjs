// Local Supabase Storage integration test. Never point this at a hosted project.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.LOCAL_SUPABASE_URL
const key = process.env.LOCAL_SUPABASE_SERVICE_KEY
if (!url || !key || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) {
  throw new Error('LOCAL_SUPABASE_URL must be loopback HTTP and local service key must be set')
}

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = `security-expiry-${randomUUID()}`
const path = 'synthetic.txt'
const payload = `Synthetic storage expiry ${randomUUID()}`
let created = false
try {
  const create = await client.storage.createBucket(bucket, { public: false })
  assert.ifError(create.error)
  created = true
  const upload = await client.storage.from(bucket).upload(path, new Blob([payload]), { contentType: 'text/plain' })
  assert.ifError(upload.error)
  const signed = await client.storage.from(bucket).createSignedUrl(path, 2)
  assert.ifError(signed.error)
  assert.ok(signed.data?.signedUrl)
  const before = await fetch(signed.data.signedUrl)
  assert.equal(before.status, 200)
  assert.equal(await before.text(), payload)
  await new Promise(resolve => setTimeout(resolve, 3500))
  const after = await fetch(signed.data.signedUrl)
  assert.ok([400, 401, 403].includes(after.status), `expired signed URL returned ${after.status}`)
  console.log(`PASS: private local Storage URL returned 200 before expiry and ${after.status} after expiry`)
} finally {
  if (created) {
    await client.storage.from(bucket).remove([path])
    await client.storage.deleteBucket(bucket)
  }
}
