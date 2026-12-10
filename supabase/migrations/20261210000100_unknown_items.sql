-- Item IDs seen in imports that the synced static data doesn't know yet (CLAUDE.md rule 4).
-- Game data only: no user, account or village IDs, so it isn't personal data.
-- Written by the web import (service role) and read by the worker's owner digest.
create table public.unknown_items (
  item_id bigint not null check (item_id > 0),
  section text not null check (section ~ '^[a-z0-9_]{1,32}$'),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Imports that contained the ID (once per import, not per copy).
  seen_count integer not null default 1 check (seen_count > 0),
  -- When the owner's Telegram digest last listed it; null = not reported yet.
  notified_at timestamptz,
  primary key (item_id, section)
);

-- RLS on with no policies: normal users can neither read nor write. Only service_role.
alter table public.unknown_items enable row level security;
revoke all on table public.unknown_items from public, anon, authenticated;
grant select, insert, update, delete on table public.unknown_items to service_role;

-- p_items: [{"item_id": 90000062, "section": "equipment"}, ...] from one import.
create function public.record_unknown_items(p_items jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.unknown_items as u (item_id, section)
  select distinct (e->>'item_id')::bigint, e->>'section'
  from (select e from jsonb_array_elements(p_items) e limit 500) items
  on conflict (item_id, section) do update
    set last_seen_at = now(), seen_count = u.seen_count + 1;
$$;
revoke all on function public.record_unknown_items(jsonb) from public, anon, authenticated;
grant execute on function public.record_unknown_items(jsonb) to service_role;

-- The owner's linked Telegram chat, found by the configured owner email (worker OWNER_EMAIL).
create function public.owner_telegram_chat(p_email text) returns bigint
language sql stable security definer set search_path = '' as $$
  select p.telegram_chat_id
  from auth.users u join public.profiles p on p.user_id = u.id
  where lower(u.email) = lower(p_email) and p.telegram_chat_id is not null
  limit 1;
$$;
revoke all on function public.owner_telegram_chat(text) from public, anon, authenticated;
grant execute on function public.owner_telegram_chat(text) to service_role;
