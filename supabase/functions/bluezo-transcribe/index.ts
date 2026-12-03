import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { readLimitedBytes, RequestBodyTooLarge } from '../_shared/requestBody.ts'
import { visitorIdentity } from '../_shared/visitorIdentity.ts'

function originAllowed(origin: string | null) {
  if (!origin) return true
  try {
    const url = new URL(origin)
    if (url.protocol === 'http:' && url.port === '5173' && ['localhost', '127.0.0.1'].includes(url.hostname)) return true
    if (origin === 'https://mrugo.pages.dev') return true
    if (origin === 'https://mrugo.dev') return true
    return (Deno.env.get('PORTFOLIO_ORIGINS') ?? '').split(',').map(value => value.trim()).includes(origin)
  } catch { return false }
}

function json(status: number, data: object, origin: string | null) {
  return Response.json(data, { status, headers: {
    'Access-Control-Allow-Origin': origin && originAllowed(origin) ? origin : 'null',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  } })
}

Deno.serve(async request => {
  const origin = request.headers.get('origin')
  if (!originAllowed(origin)) return json(403, { error: 'Origin not allowed' }, origin)
  if (request.method === 'OPTIONS') return json(200, { ok: true }, origin)
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed' }, origin)
  const key = Deno.env.get('GROQ_API_KEY')
  if (!key) return json(503, { error: 'Transcription is not configured' }, origin)
  const contentType = (request.headers.get('content-type') || '').split(';')[0]
  if (!['audio/webm', 'audio/ogg', 'audio/wav', 'audio/mpeg', 'audio/mp4'].includes(contentType)) return json(415, { error: 'Unsupported recording format' }, origin)
  let audio: Uint8Array<ArrayBuffer>
  try { audio = await readLimitedBytes(request, 10 * 1024 * 1024) }
  catch (error) { return json(error instanceof RequestBodyTooLarge ? 413 : 400, { error: 'Voice note is empty or too large' }, origin) }
  if (!audio.byteLength) return json(400, { error: 'Voice note is empty' }, origin)
  const url = Deno.env.get('SUPABASE_URL')
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  const secret = keys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !secret) return json(503, { error: 'Transcription is temporarily unavailable' }, origin)
  const db = createClient(url, secret, { auth: { persistSession: false } })
  const identity = visitorIdentity(request, 'unknown')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${key}:${identity}`))
  const visitorHash = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
  const { data: allowed, error: attemptError } = await db.rpc('portfolio_claim_attempt', { p_kind: 'transcribe', p_hash: visitorHash })
  if (attemptError || typeof allowed !== 'boolean') return json(503, { error: 'Transcription is temporarily unavailable' }, origin)
  if (!allowed) return json(429, { error: 'Please try again later' }, origin)
  const extension = contentType === 'audio/mpeg' ? 'mp3' : contentType === 'audio/wav' ? 'wav' : contentType === 'audio/ogg' ? 'ogg' : contentType === 'audio/mp4' ? 'mp4' : 'webm'
  const form = new FormData()
  form.set('model', 'whisper-large-v3-turbo')
  form.set('response_format', 'json')
  form.set('file', new Blob([audio], { type: contentType }), `voice-note.${extension}`)
  try {
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) return json(502, { error: 'Transcription service did not accept the voice note' }, origin)
    const result = await response.json()
    const text = typeof result.text === 'string' ? result.text.trim() : ''
    return text ? json(200, { text }, origin) : json(422, { error: 'No speech was detected' }, origin)
  } catch { return json(502, { error: 'Transcription is temporarily unavailable' }, origin) }
})
