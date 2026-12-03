// Run only against an isolated PostgreSQL database with the security migration applied.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomBytes, randomUUID } from 'node:crypto'

const run = promisify(execFile)
const psql = process.env.PORTFOLIO_TEST_PSQL || 'psql'
const connection = process.env.PORTFOLIO_TEST_DATABASE_URL
if (!connection) throw new Error('PORTFOLIO_TEST_DATABASE_URL must point to an isolated database')

async function query(sql) {
  const { stdout } = await run(psql, ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', connection, '-c', sql])
  return stdout.trim().split(/\r?\n/).at(-1)
}

const hash = randomBytes(32).toString('hex')
const attempts = await Promise.all(Array.from({ length: 24 }, () =>
  query(`set role service_role; select public.portfolio_claim_attempt('inquiry','${hash}');`)))
assert.equal(attempts.filter(value => value === 't').length, 5)
assert.equal(await query(`select count(*) from public.portfolio_submission_attempts where visitor_hash='${hash}';`), '5')

const reference = `ugo-${randomBytes(10).toString('hex')}`
const orderId = randomUUID()
await query(`insert into public.portfolio_payment_orders (id,reference,item_title,buyer_email,buyer_name,amount_minor,currency,status,test_mode)
  values ('${orderId}','${reference}','Concurrency test','buyer@example.test','Buyer',50000,'NGN','pending',true);`)
const settlements = await Promise.all(Array.from({ length: 16 }, () =>
  query(`set role service_role; select public.portfolio_settle_verified_payment('${reference}',50000,'NGN','buyer@example.test',now());`)))
assert.equal(settlements.filter(value => value === 'paid_new').length, 1)
assert.equal(settlements.filter(value => value === 'paid_existing').length, 15)
assert.equal(await query(`select count(*) from public.portfolio_receipts where provider_reference='${reference}';`), '1')
assert.equal(await query(`select status from public.portfolio_payment_orders where reference='${reference}';`), 'paid')
console.log('PostgreSQL concurrency: 5/24 claims admitted; 1/16 settlements newly paid; one receipt')
