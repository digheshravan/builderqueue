-- BuilderQueue initial schema (docs/ARCHITECTURE.md). All times are UTC timestamptz.

create extension if not exists pgcrypto;

-- profiles: one row per auth user, created by trigger on signup
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'Asia/Kolkata',
  sleep_start time not null default '00:30',
  sleep_end time not null default '07:30',
  wake_buffer_min int not null default 15 check (wake_buffer_min between 0 and 240),
  busy_start time,
  busy_end time,
  warn_hours int not null default 24 check (warn_hours between 1 and 72),
  telegram_chat_id bigint,
  telegram_link_code text unique,
  quiet boolean not null default false
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tag text not null check (tag ~ '^#[0-9A-Z]{3,15}$'),
  nickname text not null check (char_length(nickname) between 1 and 40),
  th_level int,
  builder_count int not null check (builder_count between 0 and 20),
  bb_builder_count int not null default 2 check (bb_builder_count between 0 and 5),
  last_export_at timestamptz,
  raw_export jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, tag)
);
create index accounts_user_idx on public.accounts (user_id);

create table public.lanes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  kind text not null check (kind in ('builder', 'lab', 'pet', 'bb_builder', 'helper')),
  slot int not null check (slot >= 1),
  current_item_id int,
  current_from_level int,
  finish_at timestamptz, -- null = idle; helper lanes: ready-again time
  flags jsonb not null default '{}'::jsonb,
  unique (account_id, kind, slot)
);

create table public.queue_items (
  id uuid primary key default gen_random_uuid(),
  lane_id uuid not null references public.lanes (id) on delete cascade,
  position int not null check (position >= 1),
  item_id int not null,
  target_level int not null,
  resource text not null,
  cost bigint not null check (cost >= 0),
  duration_sec int not null check (duration_sec >= 0),
  status text not null default 'queued' check (status in ('queued', 'started', 'skipped')),
  created_at timestamptz not null default now()
);
create index queue_items_lane_idx on public.queue_items (lane_id, position);

create table public.loot (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  gold bigint not null default 0,
  elixir bigint not null default 0,
  dark bigint not null default 0,
  gold_rate bigint not null default 0,
  elixir_rate bigint not null default 0,
  dark_rate bigint not null default 0,
  storage_gold bigint,
  storage_elixir bigint,
  storage_dark bigint,
  updated_at timestamptz not null default now()
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  lane_id uuid references public.lanes (id) on delete cascade,
  queue_item_id uuid references public.queue_items (id) on delete set null,
  type text not null check (type in ('warn', 'free', 'sleep_heads_up', 'helper')),
  due_at timestamptz not null,
  send_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'snoozed', 'cancelled')),
  sent_at timestamptz,
  telegram_message_id bigint,
  payload jsonb not null default '{}'::jsonb
);
create index reminders_due_idx on public.reminders (status, send_at);

-- Create a profile for every new auth user.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ownership helper for child tables (lanes, queue_items, loot, reminders have no user_id).
create function public.owns_account(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accounts a
    where a.id = p_account_id and a.user_id = (select auth.uid())
  );
$$;

create function public.owns_lane(p_lane_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lanes l
    join public.accounts a on a.id = l.account_id
    where l.id = p_lane_id and a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.owns_account(uuid) from public;
revoke all on function public.owns_lane(uuid) from public;
grant execute on function public.owns_account(uuid) to authenticated;
grant execute on function public.owns_lane(uuid) to authenticated;

-- Row Level Security: a user sees only their own data.
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.lanes enable row level security;
alter table public.queue_items enable row level security;
alter table public.loot enable row level security;
alter table public.reminders enable row level security;

create policy profiles_own on public.profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy accounts_own on public.accounts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy lanes_own on public.lanes
  for all to authenticated
  using (public.owns_account(account_id))
  with check (public.owns_account(account_id));

create policy queue_items_own on public.queue_items
  for all to authenticated
  using (public.owns_lane(lane_id))
  with check (public.owns_lane(lane_id));

create policy loot_own on public.loot
  for all to authenticated
  using (public.owns_account(account_id))
  with check (public.owns_account(account_id));

create policy reminders_own on public.reminders
  for all to authenticated
  using (public.owns_account(account_id))
  with check (public.owns_account(account_id));

-- Telegram chat ids are written by the worker (service role) only. Column privileges only
-- bite once the table-wide grant is gone, so revoke it and grant the editable columns back.
revoke insert, update on public.profiles from authenticated, anon;
grant update (timezone, sleep_start, sleep_end, wake_buffer_min, busy_start, busy_end,
  warn_hours, telegram_link_code, quiet) on public.profiles to authenticated;
revoke all on all tables in schema public from anon;
revoke delete on public.profiles from authenticated;
revoke truncate, references, trigger on all tables in schema public from authenticated;
