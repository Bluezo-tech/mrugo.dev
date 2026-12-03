// Emit a minimal synthetic Supabase-like policy catalog for local migration tests.
import { readFileSync } from 'node:fs'
const migration = readFileSync('supabase/migrations/20261203_admin_identity_preparation.sql', 'utf8')
const matches = [...migration.matchAll(/alter policy "([^"]+)" on (public|storage)\.([a-z_]+)/g)]
const tables = [...new Set(matches.map(match => `${match[2]}.${match[3]}`))]
console.log(`create schema auth; create schema storage;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt()->>'sub','')::uuid $$;`)
for (const table of tables) console.log(`create table ${table} (id integer, published boolean, deleted_at timestamptz, bucket_id text); alter table ${table} enable row level security;`)
for (const [, name, schema, table] of matches) console.log(`create policy "${name}" on ${schema}.${table} for all using (false) with check (false);`)
