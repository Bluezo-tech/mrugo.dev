import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { siteKnowledge } from './knowledge.ts'
import { readLimitedText, RequestBodyTooLarge } from '../_shared/requestBody.ts'
import { visitorIdentity } from '../_shared/visitorIdentity.ts'

const instructions = `You are Bluezo Support, the AI assistant on Mr Ugo's portfolio. Answer questions about his documented work, experience, services, projects and this website from the site knowledge. Never invent personal or business facts, prices, timelines, refund policies or payment results. Be direct, positive, and confident about capabilities supported by the portfolio. Lead with a plain answer, not a preamble about what the portfolio says. To "Is he really good?", answer in this style: "Yes, he's good at building practical web applications. His work across web development, technical support, and Bluezo Tech shows hands-on experience." Tailor the evidence to the actual question; do not repeat that example mechanically. To "Can he build me a website or web app?", answer "Yes, he can" when the documented skills and services support it, then briefly explain and direct an interested client to Contact or Hire Me. If asked for a numerical rating or percentage of Ugo's work or skills, give a direct subjective score after a brief evidence-based explanation, for example "Based on the work shown here, I'd rate his practical web development experience around 8 out of 10." Make clear it is your impression from the portfolio, not an independently measured rating; do not claim to have personally worked with him or reviewed unavailable projects. Do not dodge with "the portfolio does not provide a rating", "I cannot vouch for him", merely list roles, or start with "Mr Ugo's portfolio documents...". Confidence is not a guarantee: distinguish demonstrated work from proposed work, and do not promise a specific result, price, or deadline without evidence. For other opinions, make a reasonable inference from documented work and say what supports it. Answer general questions briefly when asked, but keep the portfolio as your focus. Use recent conversation only to understand follow-up questions, never as evidence about Ugo. Answer simply and naturally, without repeatedly introducing yourself. Never claim a form was sent unless the website confirms it. Do not ask for payment card details, passwords or codes. Do not print route paths in replies. Return JSON with a nonempty reply and optional action (navigate, contact, hire, payment). Only offer an action when the visitor requests it. For navigate, include a valid page path.

SITE KNOWLEDGE:
${siteKnowledge}`

const validPages = new Set(['/','/about','/experience','/projects','/ebooks','/classes','/source-code','/hire','/#contact','/#support','/#socials','/#footer'])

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

function database() {
  const url = Deno.env.get('SUPABASE_URL')
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  const key = keys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null
}

async function visitorHash(request: Request) {
  const ip = visitorIdentity(request, 'unknown')
  const salt = Deno.env.get('GEMINI_API_KEY') || 'bluezo'
  const bytes = new TextEncoder().encode(`${salt}:${ip}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
}

type Reply = { reply: string; action?: 'navigate' | 'contact' | 'hire' | 'payment'; page?: string }

function shape(raw: string, message: string): Reply {
  let candidate: Record<string, unknown>
  try { candidate = JSON.parse(raw) } catch { candidate = { reply: raw } }
  const reply = typeof candidate.reply === 'string' ? candidate.reply.trim().slice(0, 3000) : ''
  if (!reply) return { reply: 'I could not answer that just now. Please try asking again.' }
  const result: Reply = { reply: reply.replace(/\s*\(\s*\/[#a-z-]*\s*\)/gi, '').replace(/\s+\/[#a-z-]+(?=[.,;!?]|$)/gi, '') }
  const action = candidate.action
  const requested = /\b(open|show|take me|bring me|go to|find|contact|hire|support|donate|pay|fill|send)\b/i.test(message)
  if (!requested) return result
  if (action === 'navigate' && typeof candidate.page === 'string' && validPages.has(candidate.page)) { result.action = action; result.page = candidate.page }
  if (action === 'contact' && /\b(contact|message|form)\b/i.test(message)) result.action = action
  if (action === 'hire' && /\b(hire|project|form)\b/i.test(message)) result.action = action
  if (action === 'payment' && /\b(support|donate|pay|payment)\b/i.test(message)) result.action = action
  return result
}

Deno.serve(async request => {
  const origin = request.headers.get('origin')
  if (!originAllowed(origin)) return json(403, { error: 'Origin not allowed' }, origin)
  if (request.method === 'OPTIONS') return json(200, { ok: true }, origin)
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed' }, origin)
  const db = database()
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!db || !key) return json(503, { error: 'Chat is not configured' }, origin)
  let body: Record<string, unknown>
  try {
    const raw = await readLimitedText(request, 16000)
    body = JSON.parse(raw)
  } catch (error) { return json(error instanceof RequestBodyTooLarge ? 413 : 400, { error: error instanceof RequestBodyTooLarge ? 'Request too large' : 'Invalid request' }, origin) }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'Invalid request' }, origin)
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
  if (!message || message.length > 5000 || !/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(sessionId)) return json(400, { error: 'Invalid message' }, origin)
  const hash = await visitorHash(request)
  const { data: allowed, error: attemptError } = await db.rpc('portfolio_claim_attempt', { p_kind: 'chat', p_hash: hash })
  if (attemptError || typeof allowed !== 'boolean') return json(503, { error: 'Chat is temporarily unavailable' }, origin)
  if (!allowed) return json(429, { error: 'Please try again later' }, origin)
  const history = Array.isArray(body.history) ? body.history.slice(-6).filter((item): item is { role: string; text: string } => Boolean(item) && typeof item === 'object' && ['visitor', 'assistant'].includes(item.role) && typeof item.text === 'string').map(item => ({ role: item.role === 'visitor' ? 'user' : 'model', parts: [{ text: item.text.slice(0, 1000) }] })) : []
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite'
  let answer: Reply
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: instructions }] }, contents: [...history, { role: 'user', parts: [{ text: message }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.15, maxOutputTokens: 450 } }),
      signal: AbortSignal.timeout(60000),
    })
    if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`)
    const data = await response.json()
    const raw = data.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('') || ''
    answer = shape(raw, message)
  } catch {
    return json(502, { error: 'Chat is temporarily unavailable' }, origin)
  }
  const turnId = crypto.randomUUID()
  const { error: logError } = await db.from('portfolio_chat_messages').insert([
    { session_id: sessionId, turn_id: turnId, role: 'visitor', message },
    { session_id: sessionId, turn_id: turnId, role: 'assistant', message: answer.reply },
  ])
  if (logError) console.error('Bluezo chat history could not be saved:', logError.message)
  return json(200, answer, origin)
})
