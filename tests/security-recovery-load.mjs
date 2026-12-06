// Synthetic SQL recovery/load drill. No network or published ports are permitted.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomBytes, randomUUID } from 'node:crypto'
const exec = promisify(execFile)
const container = 'portfolio-security-recovery'
const run = async (...args) => (await exec('docker', args, { maxBuffer: 4 * 1024 * 1024 })).stdout.trim()
const config = JSON.parse(await run('inspect', container))[0]
assert.equal(config.HostConfig.NetworkMode, 'none')
assert.equal(Object.keys(config.HostConfig.PortBindings ?? {}).length, 0)
const sql = (database, statement) => run('exec', container, 'psql', '-U', 'postgres', '-d', database, '-XAt', '-v', 'ON_ERROR_STOP=1', '-c', statement)
const query = (statement) => sql('security_drill', statement)
const hash = randomBytes(32).toString('hex')
const durations = []
const results = []
const start = performance.now()
// Bounded 12-worker burst, 120 claims for one synthetic identity.
let next = 0
await Promise.all(Array.from({ length: 12 }, async () => {
  while (next++ < 120) {
    const begin = performance.now()
    results.push((await query(`set role service_role; select public.portfolio_claim_attempt('inquiry','${hash}');`)).split('\n').at(-1))
    durations.push(performance.now() - begin)
  }
}))
assert.equal(results.filter(x => x === 't').length, 5)
assert.equal(results.filter(x => x === 'f').length, 115)
const elapsed = performance.now() - start
const reference = `ugo-${randomBytes(10).toString('hex')}`
await query(`insert into public.portfolio_payment_orders(id,reference,kind,item_title,buyer_email,amount_minor,currency,status,test_mode) values('${randomUUID()}','${reference}','support','Synthetic restore drill','restore@example.invalid',50000,'NGN','pending',true);`)
const settlement = `set role service_role; select public.portfolio_settle_verified_payment('${reference}',50000,'NGN','restore@example.invalid',now());`
const paid = await Promise.all(Array.from({ length: 24 }, () => query(settlement)))
assert.equal(paid.filter(x => x.endsWith('paid_new')).length, 1)
assert.equal(paid.filter(x => x.endsWith('paid_existing')).length, 23)
await run('exec', container, 'pg_dump', '-U', 'postgres', '-d', 'security_drill', '-Fc', '-f', '/tmp/security-drill.dump')
const restoredDatabase = `security_restored_${randomBytes(4).toString('hex')}`
await run('exec', container, 'createdb', '-U', 'postgres', restoredDatabase)
await run('exec', container, 'pg_restore', '-U', 'postgres', '-d', restoredDatabase, '--exit-on-error', '/tmp/security-drill.dump')
const restored = (statement) => sql(restoredDatabase, statement)
assert.equal(await restored(`select count(*) from public.portfolio_receipts where provider_reference='${reference}' and status='paid' and amount_minor=50000;`), '1')
assert.equal(await restored(`select status from public.portfolio_payment_orders where reference='${reference}';`), 'paid')
assert.equal(await restored(`select has_function_privilege('anon','public.portfolio_settle_verified_payment(text,bigint,text,text,timestamptz)','execute');`), 'f')
assert.equal(await restored(`select relrowsecurity from pg_class where oid='public.portfolio_transcription_attempts'::regclass;`), 't')
assert.equal(await restored(`select count(*) from public.portfolio_retention_policy where enabled;`), '0')
assert.ok((await restored(settlement)).endsWith('paid_existing'))
await run('exec', container, 'dropdb', '-U', 'postgres', restoredDatabase)
durations.sort((a,b) => a-b)
console.log(JSON.stringify({ claims:120, workers:12, admitted:5, denied:115, errors:0,
  elapsedMs:Math.round(elapsed), p95Ms:Math.round(durations[Math.ceil(durations.length*.95)-1]),
  settlements:24, receipts:1, restore:'passed',
  scope:'Synthetic SQL schema only; timings include docker exec and psql startup. Not hosted HTTP capacity, full Supabase or private-file recovery.' }, null, 2))
