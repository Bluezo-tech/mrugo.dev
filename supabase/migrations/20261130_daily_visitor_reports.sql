create table public.portfolio_daily_visitor_reports (
  report_date date primary key,
  visits integer not null check (visits >= 0),
  page_views integer not null check (page_views >= 0),
  sent_at timestamptz not null default now()
);

alter table public.portfolio_daily_visitor_reports enable row level security;
revoke all on public.portfolio_daily_visitor_reports from anon, authenticated;
