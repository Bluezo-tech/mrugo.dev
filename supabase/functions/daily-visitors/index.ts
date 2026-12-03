import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

const accountTag = '47b74c176c9e4b1d9eba034b01444015'
const siteTag = '287cf5898b3d48a6be30f99de487ea71'
const host = 'mrugo.dev'

function json(status: number, data: object) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

function previousLagosDay() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const year = Number(parts.find(part => part.type === 'year')?.value)
  const month = Number(parts.find(part => part.type === 'month')?.value)
  const day = Number(parts.find(part => part.type === 'day')?.value)
  const todayUtc = Date.UTC(year, month - 1, day)
  const start = new Date(todayUtc - 25 * 60 * 60 * 1000)
  const end = new Date(todayUtc - 60 * 60 * 1000)
  return { start: start.toISOString(), end: end.toISOString(), reportDate: end.toISOString().slice(0, 10) }
}

function database() {
  const url = Deno.env.get('SUPABASE_URL')
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  const key = keys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null
}

async function authorized(request: Request) {
  const expected = Deno.env.get('REPORT_TRIGGER_SECRET')
  const supplied = request.headers.get('x-report-secret')
  if (!expected || !supplied) return false
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
  const [a, b] = await Promise.all([hash(expected), hash(supplied)])
  let difference = 0
  for (let index = 0; index < a.length; index++) difference |= a[index] ^ b[index]
  return difference === 0
}

type AnalyticsRow = { count?: number; sum?: { visits?: number }; dimensions?: { requestHost?: string } }

async function analytics(start: string, end: string) {
  const token = Deno.env.get('CLOUDFLARE_ANALYTICS_TOKEN')
  if (!token) throw new Error('Cloudflare Analytics token is missing')
  const query = `query DailyPortfolioVisits($account: string, $site: string, $start: Time, $end: Time) {
    viewer { accounts(filter: { accountTag: $account }) {
      rumPageloadEventsAdaptiveGroups(limit: 20, filter: {
        siteTag: $site, datetime_geq: $start, datetime_lt: $end
      }) { count sum { visits } dimensions { requestHost } }
    } }
  }`
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { account: accountTag, site: siteTag, start, end } }),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Cloudflare Analytics HTTP ${response.status}`)
  const payload = await response.json() as {
    errors?: unknown[]
    data?: { viewer?: { accounts?: { rumPageloadEventsAdaptiveGroups?: AnalyticsRow[] }[] } }
  }
  if (payload.errors?.length) throw new Error('Cloudflare Analytics query failed')
  const rows = payload.data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups
  if (!rows) throw new Error('Cloudflare Analytics returned no account data')
  const row = rows.find(item => item.dimensions?.requestHost === host)
  return { visits: Math.max(0, Math.round(row?.sum?.visits ?? 0)), pageViews: Math.max(0, Math.round(row?.count ?? 0)) }
}

async function sendTelegram(text: string) {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const chatId = Deno.env.get('TELEGRAM_CHAT_ID')
  if (!token || !chatId) throw new Error('Telegram is not configured')
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`Telegram HTTP ${response.status}`)
  const result = await response.json() as { ok?: boolean }
  if (result.ok !== true) throw new Error('Telegram rejected the report')
}

Deno.serve(async request => {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed' })
  if (!(await authorized(request))) return json(401, { error: 'Unauthorized' })
  const db = database()
  if (!db) return json(503, { error: 'Database is not configured' })
  const { start, end, reportDate } = previousLagosDay()
  try {
    const { visits, pageViews } = await analytics(start, end)
    const { error: claimError } = await db.from('portfolio_daily_visitor_reports')
      .insert({ report_date: reportDate, visits, page_views: pageViews, delivery_state: 'claimed', sent_at: null })
    if (claimError) {
      if (claimError.code === '23505') return json(200, { status: 'already_claimed', reportDate })
      throw new Error('Report claim failed')
    }
    const label = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric',
    }).format(new Date(start))
    try {
      await sendTelegram(`Mr Ugo portfolio — daily visitors\n${label}\nVisits: ${visits}\nPage views: ${pageViews}\n\nThese are estimated site visits, not a count of individual people. Open Cloudflare Web Analytics for details.`)
    } catch (error) {
      await db.from('portfolio_daily_visitor_reports').update({ delivery_state: 'delivery_unknown' }).eq('report_date', reportDate)
      throw error
    }
    const { error: saveError } = await db.from('portfolio_daily_visitor_reports')
      .update({ delivery_state: 'sent', sent_at: new Date().toISOString() }).eq('report_date', reportDate)
    if (saveError) throw new Error('Report delivery was not recorded')
    return json(200, { status: 'sent', reportDate, visits, pageViews })
  } catch (error) {
    console.error('Daily visitors report failed:', error instanceof Error ? error.message : 'unknown error')
    return json(502, { error: 'Daily report failed' })
  }
})
