import assert from 'node:assert/strict'
import test from 'node:test'
import { readLimitedBytes, readLimitedText, RequestBodyTooLarge } from '../supabase/functions/_shared/requestBody.ts'

function streamedRequest(chunks) {
  let index = 0
  return new Request('http://local.test', {
    method: 'POST',
    body: new ReadableStream({
      pull(controller) {
        if (index < chunks.length) controller.enqueue(chunks[index++])
        else controller.close()
      },
    }),
    duplex: 'half',
  })
}

test('accepts a body exactly at the byte limit', async () => {
  const request = streamedRequest([new Uint8Array([1, 2]), new Uint8Array([3, 4])])
  assert.deepEqual(await readLimitedBytes(request, 4), new Uint8Array([1, 2, 3, 4]))
})

test('rejects a streamed body when the next chunk exceeds the limit', async () => {
  const request = streamedRequest([new Uint8Array(4), new Uint8Array(4)])
  await assert.rejects(readLimitedBytes(request, 5), RequestBodyTooLarge)
})

test('enforces byte limits on multibyte text', async () => {
  const text = 'éé'
  await assert.rejects(readLimitedText(new Request('http://local.test', { method: 'POST', body: text }), 3), RequestBodyTooLarge)
})

test('returns an empty body for a request without a stream', async () => {
  assert.deepEqual(await readLimitedBytes(new Request('http://local.test'), 10), new Uint8Array())
})
