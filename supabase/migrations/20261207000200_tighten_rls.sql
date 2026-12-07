-- Tighten RLS before the worker exists (Phase 5 runs as service role and trusts reminder rows).

-- 1. A reminder may only reference a lane / queue item that belongs to the SAME account.
create function public.lane_in_account(p_lane_id uuid, p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lanes l
    join public.accounts a on a.id = l.account_id
    where l.id = p_lane_id and l.account_id = p_account_id and a.user_id = (select auth.uid())
  );
$$;

create function public.queue_item_in_account(p_queue_item_id uuid, p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.queue_items q
    join public.lanes l on l.id = q.lane_id
    join public.accounts a on a.id = l.account_id
    where q.id = p_queue_item_id and l.account_id = p_account_id and a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.lane_in_account(uuid, uuid) from public;
revoke all on function public.queue_item_in_account(uuid, uuid) from public;
grant execute on function public.lane_in_account(uuid, uuid) to authenticated;
grant execute on function public.queue_item_in_account(uuid, uuid) to authenticated;

drop policy reminders_own on public.reminders;
create policy reminders_own on public.reminders
  for all to authenticated
  using (public.owns_account(account_id))
  with check (
    public.owns_account(account_id)
    and (lane_id is null or public.lane_in_account(lane_id, account_id))
    and (queue_item_id is null or public.queue_item_in_account(queue_item_id, account_id))
  );

-- 2. telegram_link_code is system-generated (Phase 5, via a security-definer function), not user-editable.
revoke update on public.profiles from authenticated;
grant update (timezone, sleep_start, sleep_end, wake_buffer_min, busy_start, busy_end, warn_hours, quiet)
  on public.profiles to authenticated;

-- 3. Tables created by later migrations must not be readable by anon either.
alter default privileges in schema public revoke all on tables from anon;
