// Run with owner-provided environment variables; never put secrets in arguments.
// Requires PostgreSQL 17+ pg_dump and age. Writes encrypted payloads only.
import { spawn } from 'node:child_process'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { mkdir, writeFile, rename } from 'node:fs/promises'
import { resolve, join, relative, isAbsolute } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { backupHeaders, backupFetch } from './backup-auth.mjs'

const env = process.env
for (const name of ['BACKUP_ROOT','BACKUP_AGE_RECIPIENT','SUPABASE_BACKUP_URL','SUPABASE_BACKUP_KEY','PGHOST','PGUSER','PGDATABASE']) {
  if (!env[name]) throw new Error(`Missing ${name}`)
}
// A one-off interactive run may provide PGPASSWORD in its child-process
// environment; scheduled jobs should use a restricted PGPASSFILE instead.
if (!env.PGPASSFILE && !env.PGPASSWORD) throw new Error('Missing PGPASSFILE or PGPASSWORD')
const root = resolve(env.BACKUP_ROOT)
const rel = relative(process.cwd(), root)
if (!rel.startsWith('..') && !isAbsolute(rel)) throw new Error('Backup destination must be outside repository')
const url = new URL(env.SUPABASE_BACKUP_URL)
const isolated = env.BACKUP_ISOLATED_TEST === '1'
if (isolated) {
  if (url.href !== 'http://127.0.0.1:54321/' || env.PGHOST !== '127.0.0.1' ||
      env.BACKUP_CONFIRMED_PROJECT !== 'isolated-local' || env.PGSSLMODE !== 'disable' ||
      env.BACKUP_LOCAL_DB_CONTAINER !== 'supabase_db_portfolio-security-local') {
    throw new Error('Isolated backup test requires the fixed loopback Supabase stack')
  }
} else {
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co')) throw new Error('Expected hosted Supabase HTTPS URL')
  if (env.BACKUP_CONFIRMED_PROJECT !== url.hostname.split('.')[0]) throw new Error('Explicit project confirmation required')
  if (env.PGSSLMODE !== 'verify-full') throw new Error('Database TLS verification required: PGSSLMODE=verify-full')
  if (env.BACKUP_LOCAL_DB_CONTAINER) throw new Error('Local database container is test-only')
}
const dir = join(root, `${new Date().toISOString().replaceAll(':','-')}-${randomUUID()}.partial`)
await mkdir(dir, { recursive:true, mode:0o700 })
const completed = (child, label) => new Promise((res,rej) => {
  child.once('error', () => rej(new Error(`${label} could not start`)))
  child.once('exit', code => code === 0 ? res() : rej(new Error(`${label} failed; incomplete backup retained`)))
})
async function encrypt(stream, filename) {
  const age = spawn(env.AGE_BIN || 'age', ['-r', env.BACKUP_AGE_RECIPIENT, '-o', join(dir,filename)], { stdio:['pipe','ignore','ignore'] })
  try { await Promise.all([completed(age,'Encryption'), pipeline(stream, age.stdin)]) }
  catch(error) { age.kill(); throw error }
}
try {
  const dump = isolated
    ? spawn('docker', ['exec', env.BACKUP_LOCAL_DB_CONTAINER, 'pg_dump', '-U', 'postgres', '-d', 'postgres', '--format=custom', '--no-password'], { stdio:['ignore','pipe','ignore'] })
    : spawn(env.PG_DUMP_BIN || 'pg_dump', ['--format=custom','--no-password'], { stdio:['ignore','pipe','ignore'], env })
  try { await Promise.all([completed(dump,'Database dump'), encrypt(dump.stdout,'database.dump.age')]) }
  catch(error) { dump.kill(); throw error }
  const client = createClient(url.href, env.SUPABASE_BACKUP_KEY, {
    auth:{ persistSession:false,autoRefreshToken:false },
    global:{ fetch:backupFetch(env.SUPABASE_BACKUP_KEY) },
  })
  const { data:buckets, error } = await client.storage.listBuckets()
  if (error) throw new Error('Bucket inventory failed')
  const manifest = { version:1, project:env.BACKUP_CONFIRMED_PROJECT, started:dir.split(/[\\/]/).at(-1), buckets, objects:[] }
  for (const bucket of buckets) {
    const folders = ['']
    while (folders.length) {
      const prefix = folders.pop()
      for (let offset=0;;offset+=100) {
        const { data:items,error } = await client.storage.from(bucket.id).list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}})
        if (error) throw new Error('Object inventory failed')
        for (const item of items) {
          const path = prefix ? `${prefix}/${item.name}` : item.name
          if (!item.id) { folders.push(path); continue }
          const id = randomUUID()
          const objectUrl = new URL(`/storage/v1/object/authenticated/${encodeURIComponent(bucket.id)}/${path.split('/').map(encodeURIComponent).join('/')}`,url)
          const response = await fetch(objectUrl,{headers:backupHeaders(env.SUPABASE_BACKUP_KEY),signal:AbortSignal.timeout(300000),redirect:'error'})
          if (!response.ok || !response.body) throw new Error('Object download failed')
          const digest = createHash('sha256'); let size=0
          async function* chunks() { for await (const chunk of response.body) { digest.update(chunk); size+=chunk.length; yield chunk } }
          await encrypt(Readable.from(chunks()),`${id}.age`)
          manifest.objects.push({bucket:bucket.id,path,file:`${id}.age`,size,sha256:digest.digest('hex'),metadata:item.metadata})
        }
        if(items.length<100) break
      }
    }
  }
  // The manifest contains private object names, so encrypt it too.
  await encrypt(Readable.from([JSON.stringify(manifest)]),'manifest.json.age')
  await writeFile(join(dir,'COMPLETE.json'),JSON.stringify({finished:new Date().toISOString(),objects:manifest.objects.length,scope:'Logical database plus Storage objects; not an atomic cross-service snapshot. Secrets and service configuration require separate recovery.'}))
  await rename(dir,dir.replace(/\.partial$/,'.complete'))
  console.log('Encrypted backup complete. Off-device copy and isolated restore verification still required.')
} catch {
  console.error('Backup failed; partial directory is NOT a recovery point. No credentials or object names logged.')
  process.exitCode=1
}
