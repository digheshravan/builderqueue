-- Security review 2026-12-11 (docs/SECURITY_REVIEW.md H1, H3, L2).
-- Signed-in users could write every column of their own rows through the public API, which let
-- one account flood the reminder queue or fill the database. Writes now go through server code
-- and checked functions; direct API writes keep only the few edits the app makes itself.

-- 1. Direct writes: revoke everything, then grant back only what the app uses.
revoke insert, update, delete, truncate on
  public.accounts, public.lanes, public.queue_items, public.reminders, public.loot, public.profiles
  from anon, authenticated;

grant update (nickname), delete on public.accounts to authenticated;          -- accounts/actions.ts
grant update (reminders_muted_job) on public.lanes to authenticated;          -- dashboard/actions.ts
grant update (cost, duration_sec), delete on public.queue_items to authenticated; -- db/queue.ts
grant insert (account_id, gold, elixir, dark, gold_rate, elixir_rate, dark_rate,
              storage_gold, storage_elixir, storage_dark, updated_at),
      update (account_id, gold, elixir, dark, gold_rate, elixir_rate, dark_rate,
              storage_gold, storage_elixir, storage_dark, updated_at)
  on public.loot to authenticated;                                            -- db/loot.ts
grant update (timezone, sleep_start, sleep_end, wake_buffer_min, busy_start, busy_end,
              warn_hours, quiet, warn_kinds)
  on public.profiles to authenticated;                                        -- settings/actions.ts

-- 2. Functions users call now run with owner rights, so they check ownership themselves.
create or replace function public.add_queue_item(p_lane_id uuid, p_item_id integer, p_target_level integer,
  p_resource text, p_cost bigint, p_duration_sec integer, p_max_copies integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_account uuid;
  v_id uuid;
begin
  select a.id into v_account
    from public.lanes l join public.accounts a on a.id = l.account_id
   where l.id = p_lane_id and l.kind not in ('helper', 'goblin') and a.user_id = (select auth.uid())
     for update of a;
  if v_account is null then
    raise exception 'lane_not_found';
  end if;

  if (select count(*) from public.queue_items q
       where q.lane_id = p_lane_id and q.status = 'queued') >= 3 then
    raise exception 'queue_full';
  end if;

  if (select count(*) from public.queue_items q join public.lanes l on l.id = q.lane_id
       where l.account_id = v_account and q.status = 'queued'
         and q.item_id = p_item_id and q.target_level = p_target_level) >= p_max_copies then
    raise exception 'already_queued';
  end if;

  insert into public.queue_items (lane_id, position, item_id, target_level, resource, cost, duration_sec)
  select p_lane_id, coalesce(max(q.position), 0) + 1, p_item_id, p_target_level, p_resource, p_cost,
         p_duration_sec
    from public.queue_items q where q.lane_id = p_lane_id
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.reorder_queue(p_lane_id uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_account uuid;
begin
  select a.id into v_account
    from public.lanes l join public.accounts a on a.id = l.account_id
   where l.id = p_lane_id and a.user_id = (select auth.uid())
     for update of a;
  if v_account is null then
    raise exception 'lane_not_found';
  end if;

  if (select coalesce(array_agg(q.id order by q.id), '{}') from public.queue_items q
       where q.lane_id = p_lane_id and q.status = 'queued')
     is distinct from (select coalesce(array_agg(x order by x), '{}') from unnest(p_ids) as x) then
    raise exception 'queue_changed';
  end if;

  update public.queue_items q
     set position = array_position(p_ids, q.id)
   where q.lane_id = p_lane_id and q.status = 'queued';
end;
$$;

create or replace function public.set_builder_count(p_account_id uuid, p_count integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.accounts a
     set builder_count = p_count, builder_count_manual = true
   where a.id = p_account_id and a.user_id = (select auth.uid());
  if not found then
    raise exception 'account_not_found';
  end if;
  insert into public.lanes (account_id, kind, slot)
  select p_account_id, 'builder', s from generate_series(1, p_count) as s
  on conflict (account_id, kind, slot) do nothing;
end;
$$;

-- Called by the web app (the user's login) and by the worker (service role).
create or replace function public.replace_lane_reminders(p_lane uuid, p_revision bigint, p_rows jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 100 then
    raise exception 'bad_reminder_rows';
  end if;
  if coalesce((select auth.jwt() ->> 'role'), '') <> 'service_role' and not exists (
    select from public.lanes l join public.accounts a on a.id = l.account_id
     where l.id = p_lane and a.user_id = (select auth.uid())) then
    raise exception 'lane_not_found';
  end if;
  perform 1 from public.lanes where id = p_lane for update;
  if exists (select from public.reminders where lane_id = p_lane and lease_until > now()) then
    update public.lanes set reminders_dirty = true where id = p_lane;
    return true;
  end if;
  return public.replace_unclaimed_reminders(p_lane, p_revision, p_rows);
end;
$$;

-- Internal helpers: only reachable through the checked functions above.
revoke execute on function public.apply_import(text, int, int, timestamptz, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.reconcile_import(text, int, int, timestamptz, jsonb, jsonb, jsonb, uuid[]) from public, anon, authenticated;
revoke execute on function public.replace_unclaimed_reminders(uuid, bigint, jsonb) from public, anon, authenticated;

-- L2: policy helpers need no anonymous access.
revoke execute on function public.owns_account(uuid) from public, anon;
revoke execute on function public.owns_lane(uuid) from public, anon;
revoke execute on function public.lane_in_account(uuid, uuid) from public, anon;
revoke execute on function public.queue_item_in_account(uuid, uuid) from public, anon;

-- 3. Size and count caps, so one user can't fill the database.
alter table public.accounts
  add constraint accounts_raw_export_size check (octet_length(raw_export::text) <= 1200000);
alter table public.lanes
  add constraint lanes_slot_range check (slot between 1 and 20);

create function public.enforce_row_caps() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'accounts' then
    if (select count(*) from public.accounts where user_id = new.user_id) >= 20 then
      raise exception 'account_limit' using errcode = '54000';
    end if;
  elsif tg_table_name = 'reminders' then
    if (select count(*) from public.reminders
         where account_id = new.account_id and status in ('pending', 'snoozed')) >= 500 then
      raise exception 'reminder_limit' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;
create trigger accounts_cap before insert on public.accounts
  for each row execute function public.enforce_row_caps();
create trigger reminders_cap before insert on public.reminders
  for each row execute function public.enforce_row_caps();
revoke execute on function public.enforce_row_caps() from public, anon, authenticated;

-- Undo snapshots expire after 10 minutes but were never removed; clear old ones on each import.
create function public.prune_import_undo() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.import_undo where expires_at < clock_timestamp() - interval '1 day';
  return null;
end;
$$;
create trigger import_undo_prune after insert on public.import_undo
  for each statement execute function public.prune_import_undo();
revoke execute on function public.prune_import_undo() from public, anon, authenticated;

-- 4. Triggers that refresh reminders on the same user's lanes now run with owner rights, since
-- users no longer update lanes directly. Each touches only rows tied to NEW.
alter function public.settings_reminders_changed() security definer;
alter function public.lane_forecast_changed() security definer;
alter function public.prune_import_undo() security definer;
revoke execute on function public.settings_reminders_changed() from public, anon, authenticated;
revoke execute on function public.lane_forecast_changed() from public, anon, authenticated;
