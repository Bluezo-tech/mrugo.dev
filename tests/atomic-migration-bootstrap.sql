-- Minimal isolated PostgreSQL schema for migration/concurrency tests.
create table public.portfolio_submission_attempts (id bigint generated always as identity primary key, visitor_hash text not null, created_at timestamptz not null default now());
create table public.portfolio_chat_attempts (like public.portfolio_submission_attempts including all);
create table public.portfolio_payment_attempts (like public.portfolio_submission_attempts including all);
create table public.portfolio_payment_orders (
  id uuid primary key, reference text unique, access_hash text, kind text, product_id uuid,
  item_title text, buyer_email text, buyer_name text, amount_minor bigint,
  currency text, status text, verified_at timestamptz, test_mode boolean
);
create table public.portfolio_receipts (
  provider text, provider_reference text, item_title text, buyer_email text,
  buyer_name text, amount_minor bigint, currency text, status text,
  verified_at timestamptz, test_mode boolean, unique(provider,provider_reference)
);
create table public.portfolio_daily_visitor_reports (
  report_date date primary key, visits integer, page_views integer,
  sent_at timestamptz not null default now()
);
create table public.portfolio_inquiries (created_at timestamptz not null default now());
create table public.portfolio_chat_messages (created_at timestamptz not null default now());
grant select,insert,delete on public.portfolio_submission_attempts,public.portfolio_chat_attempts,public.portfolio_payment_attempts to service_role;
grant usage,select on all sequences in schema public to service_role;
grant select,update on public.portfolio_payment_orders to service_role;
grant select,insert,update on public.portfolio_receipts to service_role;
grant delete on public.portfolio_inquiries,public.portfolio_chat_messages to service_role;
