create table public.portfolio_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  turn_id uuid not null,
  role text not null check (role in ('visitor', 'assistant')),
  message text not null check (char_length(message) between 1 and 5000),
  created_at timestamptz not null default now(),
  unique (turn_id, role)
);

create index portfolio_chat_messages_session_time_idx
  on public.portfolio_chat_messages (session_id, created_at, id);
create index portfolio_chat_messages_latest_idx
  on public.portfolio_chat_messages (created_at desc);

alter table public.portfolio_chat_messages enable row level security;
revoke all on public.portfolio_chat_messages from anon, authenticated;
grant select on public.portfolio_chat_messages to authenticated;

create policy "Approved admins read Bluezo conversations"
  on public.portfolio_chat_messages for select to authenticated
  using (lower(auth.jwt() ->> 'email') in ('ugodesktop@gmail.com', 'bluezotech@gmail.com'));

create table public.portfolio_chat_attempts (
  id bigint generated always as identity primary key,
  visitor_hash text not null,
  created_at timestamptz not null default now()
);
create index portfolio_chat_attempts_lookup_idx
  on public.portfolio_chat_attempts (visitor_hash, created_at desc);
alter table public.portfolio_chat_attempts enable row level security;
revoke all on public.portfolio_chat_attempts from anon, authenticated;
