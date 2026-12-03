import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { spawnSync } from 'node:child_process'

const url = process.env.LOCAL_SUPABASE_URL
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_KEY
assert.match(url ?? '', /^http:\/\/(127\.0\.0\.1|localhost):54321$/)
assert.ok(anonKey && serviceKey)
const client = (key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const service = client(serviceKey)
const anonymous = client(anonKey)
const password = randomBytes(24).toString('base64url') + 'aA1!'
const accounts = [
  { email: `security-user-${randomUUID()}@example.invalid`, label: 'ordinary' },
  { email: 'bluezotech@gmail.com', label: 'approved-admin' },
  { email: 'ugodesktop@gmail.com', label: 'retired-admin' },
]
const ids = []
const checks = []
function localSql(sql) {
  const result = spawnSync('docker', ['exec', 'supabase_db_portfolio-security-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atc', sql], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout.trim()
}
function check(label, condition) { assert.ok(condition, label); checks.push(label) }
async function signedAccount(account) {
  const { data: created, error: createError } = await service.auth.admin.createUser({
    email: account.email, password, email_confirm: true,
  })
  assert.ifError(createError)
  ids.push(created.user.id)
  const signed = client(anonKey)
  const { data, error } = await signed.auth.signInWithPassword({ email: account.email, password })
  assert.ifError(error)
  check(`${account.label} JWT issued`, Boolean(data.session?.access_token))
  return signed
}
let ordinary, admin
try {
  ordinary = await signedAccount(accounts[0])
  admin = await signedAccount(accounts[1])
  const retiredAdmin = await signedAccount(accounts[2])
  const { data: adminRpc, error: adminRpcError } = await admin.rpc('portfolio_is_admin')
  assert.ifError(adminRpcError)
  check('legacy admin RPC allowed', adminRpc === true)
  const { data: retiredRpc, error: retiredRpcError } = await retiredAdmin.rpc('portfolio_is_admin')
  assert.ifError(retiredRpcError)
  check('retired email denied by admin RPC', retiredRpc === false)
  const { data: userRpc, error: userRpcError } = await ordinary.rpc('portfolio_is_admin')
  assert.ifError(userRpcError)
  check('ordinary RPC denied', userRpc === false)
  const { error: anonRpcError } = await anonymous.rpc('portfolio_is_admin')
  check('anonymous admin RPC denied', Boolean(anonRpcError))

  const privateTables = ['portfolio_inquiries', 'portfolio_payment_orders', 'portfolio_receipts',
    'portfolio_product_files', 'portfolio_chat_messages']
  for (const table of privateTables) {
    const { data: userRows, error: userError } = await ordinary.from(table).select('*').limit(1)
    check(`${table} ordinary cannot read`, Boolean(userError) || userRows?.length === 0)
    const { data: anonRows, error: anonError } = await anonymous.from(table).select('*').limit(1)
    check(`${table} anonymous cannot read`, Boolean(anonError) || anonRows?.length === 0)
    const { error: adminError } = await admin.from(table).select('*').limit(1)
    check(`${table} admin read permitted`, !adminError)
  }
  const inquiry = { source: 'contact', name: 'Synthetic Security User', email: 'test@example.invalid',
    subject: 'Isolated test', message: 'Synthetic authorization test.' }
  const { data: inserted, error: insertError } = await service.from('portfolio_inquiries').insert(inquiry).select('id').single()
  assert.ifError(insertError)
  const inquiryId = inserted.id
  const { data: adminInquiry, error: adminInquiryError } = await admin.from('portfolio_inquiries').select('id').eq('id', inquiryId)
  assert.ifError(adminInquiryError)
  check('admin sees synthetic inquiry', adminInquiry.length === 1)
  const { data: userInquiry } = await ordinary.from('portfolio_inquiries').select('id').eq('id', inquiryId)
  check('ordinary cannot see synthetic inquiry', userInquiry?.length === 0)
  const { error: directInsertError } = await ordinary.from('portfolio_inquiries').insert(inquiry)
  check('ordinary cannot directly insert inquiry', Boolean(directInsertError))
  await ordinary.from('portfolio_inquiries').update({ status: 'archived' }).eq('id', inquiryId)
  const { data: afterUpdate } = await service.from('portfolio_inquiries').select('status').eq('id', inquiryId).single()
  check('private status unchanged', afterUpdate.status === 'new')
  const { data: publicSection, error: publicError } = await anonymous.from('portfolio_sections').select('id').limit(1)
  check('public content readable', !publicError && publicSection.length > 0)
  const { error: publicUpdateError } = await ordinary.from('portfolio_sections').update({ content: { hostile: true } }).eq('id', publicSection[0].id)
  check('ordinary content edit filtered', !publicUpdateError)
  const { data: content } = await service.from('portfolio_sections').select('content').eq('id', publicSection[0].id).single()
  check('public content unchanged', content.content.hostile !== true)

  const privatePath = `security-${randomUUID()}.pdf`
  const bytes = new Blob([new Uint8Array([37,80,68,70,45,49,46,55])], { type: 'application/pdf' })
  const { error: ordinaryUpload } = await ordinary.storage.from('portfolio-products').upload(privatePath, bytes)
  check('ordinary private upload denied', Boolean(ordinaryUpload))
  const { error: adminUpload } = await admin.storage.from('portfolio-products').upload(privatePath, bytes)
  check('admin private upload allowed', !adminUpload)
  const { data: ordinaryDownload, error: ordinaryDownloadError } = await ordinary.storage.from('portfolio-products').download(privatePath)
  check('ordinary private download denied', Boolean(ordinaryDownloadError) || !ordinaryDownload)
  const { data: adminDownload, error: adminDownloadError } = await admin.storage.from('portfolio-products').download(privatePath)
  check('admin private download allowed', !adminDownloadError && adminDownload?.size === 8)
  await admin.storage.from('portfolio-products').remove([privatePath])
  localSql(`insert into portfolio_private.admin_user_ids(user_id) values ('${ids[1]}'); update portfolio_private.admin_auth_config set use_user_ids=true where singleton;`)
  const { data: idAdmin } = await admin.rpc('portfolio_is_admin')
  const { data: idUser } = await ordinary.rpc('portfolio_is_admin')
  check('ID mode approves allowlisted admin UUID', idAdmin === true)
  check('ID mode denies ordinary UUID', idUser === false)
  const { data: idInquiry } = await admin.from('portfolio_inquiries').select('id').eq('id', inquiryId)
  check('ID mode preserves admin private access', idInquiry?.length === 1)
  localSql('update portfolio_private.admin_auth_config set use_user_ids=false where singleton;')
  localSql(`delete from portfolio_private.admin_user_ids where user_id='${ids[1]}';`)
  await service.from('portfolio_inquiries').delete().eq('id', inquiryId)
  console.log(`PASS ${checks.length} local Auth, PostgREST, and Storage checks`)
} finally {
  localSql('update portfolio_private.admin_auth_config set use_user_ids=false where singleton;')
  for (const id of ids) await service.auth.admin.deleteUser(id)
}
