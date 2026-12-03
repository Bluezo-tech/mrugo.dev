-- Service-role-only claim. The transaction advisory lock serializes requests for
-- one visitor and purpose before the count and insert, including across workers.
create or replace function public.portfolio_claim_attempt(p_kind text, p_hash text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  attempt_table text;
  maximum integer;
  used integer;
begin
  if p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid visitor hash';
  end if;
  case p_kind
    when 'inquiry' then attempt_table := 'portfolio_submission_attempts'; maximum := 5;
    when 'payment' then attempt_table := 'portfolio_payment_attempts'; maximum := 10;
    when 'chat' then attempt_table := 'portfolio_chat_attempts'; maximum := 60;
    when 'transcribe' then attempt_table := 'portfolio_transcription_attempts'; maximum := 60;
    else raise exception 'Invalid attempt kind';
  end case;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_kind || ':' || p_hash, 0));
  execute pg_catalog.format('select count(*) from public.%I where visitor_hash = $1 and created_at >= pg_catalog.now() - interval ''1 hour''', attempt_table)
    into used using p_hash;
  if used >= maximum then return false; end if;
  execute pg_catalog.format('insert into public.%I (visitor_hash) values ($1)', attempt_table) using p_hash;
  return true;
end;
$$;
revoke all on function public.portfolio_claim_attempt(text, text) from public, anon, authenticated;
grant execute on function public.portfolio_claim_attempt(text, text) to service_role;

create table public.portfolio_transcription_attempts (
  id bigint generated always as identity primary key,
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index portfolio_transcription_attempts_lookup_idx
  on public.portfolio_transcription_attempts(visitor_hash, created_at desc);
alter table public.portfolio_transcription_attempts enable row level security;
revoke all on public.portfolio_transcription_attempts from anon, authenticated;
grant select, insert, delete on public.portfolio_transcription_attempts to service_role;
grant usage, select on sequence public.portfolio_transcription_attempts_id_seq to service_role;

-- Called only after server-side Paystack verification. Row locking and the
-- single database transaction keep receipt and order state in sync.
create or replace function public.portfolio_settle_verified_payment(
  p_reference text, p_amount_minor bigint, p_currency text,
  p_buyer_email text, p_verified_at timestamptz
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  payment_order public.portfolio_payment_orders%rowtype;
  receipt_status text;
begin
  select * into payment_order from public.portfolio_payment_orders
    where reference = p_reference for update;
  if not found then return 'missing'; end if;
  if payment_order.status = 'paid' then return 'paid_existing'; end if;
  if payment_order.status <> 'pending' then return 'not_pending'; end if;
  if p_amount_minor is distinct from payment_order.amount_minor
    or p_currency is distinct from payment_order.currency
    or pg_catalog.lower(p_buyer_email) is distinct from pg_catalog.lower(payment_order.buyer_email)
    or p_verified_at is null then return 'mismatch'; end if;
  insert into public.portfolio_receipts
    (provider, provider_reference, item_title, buyer_email, buyer_name,
     amount_minor, currency, status, verified_at, test_mode)
    values ('paystack', p_reference, payment_order.item_title,
      payment_order.buyer_email, payment_order.buyer_name,
      payment_order.amount_minor, payment_order.currency, 'paid',
      p_verified_at, payment_order.test_mode)
    on conflict (provider, provider_reference) do nothing;
  select status into receipt_status from public.portfolio_receipts
    where provider = 'paystack' and provider_reference = p_reference for update;
  if receipt_status is distinct from 'paid' then
    raise exception 'Receipt state conflict';
  end if;
  update public.portfolio_payment_orders set status = 'paid', verified_at = p_verified_at
    where id = payment_order.id;
  return 'paid_new';
end;
$$;
revoke all on function public.portfolio_settle_verified_payment(text,bigint,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.portfolio_settle_verified_payment(text,bigint,text,text,timestamptz) to service_role;

-- Existing rows were recorded only after delivery, so mark them sent.
-- New rows are claimed before the external request; uncertain deliveries require
-- manual review rather than an automatic resend that could duplicate Telegram.
alter table public.portfolio_daily_visitor_reports
  add column delivery_state text not null default 'sent'
  check (delivery_state in ('claimed', 'sent', 'delivery_unknown'));
alter table public.portfolio_daily_visitor_reports
  alter column sent_at drop not null,
  alter column sent_at drop default;

-- Retention is explicitly opt-in until the owner approves the periods.
create table public.portfolio_retention_policy (
  category text primary key check (category in ('inquiries','chat_messages','inquiry_attempts','payment_attempts','chat_attempts','transcription_attempts')),
  keep_days integer not null check (keep_days between 1 and 3650),
  enabled boolean not null default false
);
insert into public.portfolio_retention_policy (category, keep_days) values
  ('inquiries', 365), ('chat_messages', 90), ('inquiry_attempts', 30),
  ('payment_attempts', 30), ('chat_attempts', 30), ('transcription_attempts', 30);
alter table public.portfolio_retention_policy enable row level security;
revoke all on public.portfolio_retention_policy from public, anon, authenticated;
grant select, update on public.portfolio_retention_policy to service_role;

create or replace function public.portfolio_delete_expired_data()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  retention record;
  target_table text;
  removed integer;
  summary jsonb := '{}'::jsonb;
begin
  for retention in select category, keep_days from public.portfolio_retention_policy where enabled loop
    target_table := case retention.category
      when 'inquiries' then 'portfolio_inquiries'
      when 'chat_messages' then 'portfolio_chat_messages'
      when 'inquiry_attempts' then 'portfolio_submission_attempts'
      when 'payment_attempts' then 'portfolio_payment_attempts'
      when 'chat_attempts' then 'portfolio_chat_attempts'
      when 'transcription_attempts' then 'portfolio_transcription_attempts'
    end;
    execute pg_catalog.format('delete from public.%I where created_at < pg_catalog.now() - pg_catalog.make_interval(days => $1)', target_table)
      using retention.keep_days;
    get diagnostics removed = row_count;
    summary := summary || pg_catalog.jsonb_build_object(retention.category, removed);
  end loop;
  return summary;
end;
$$;
revoke all on function public.portfolio_delete_expired_data() from public, anon, authenticated;
grant execute on function public.portfolio_delete_expired_data() to service_role;
