-- Phase 3: queue RPCs and a user-set builder count. All functions run as the caller
-- (security invoker), so RLS applies.

alter table public.accounts add column builder_count_manual boolean not null default false;

-- A re-import must not undo a builder count the user chose.
create or replace function public.apply_import(
  p_tag text,
  p_th_level int,
  p_builder_count int,
  p_exported_at timestamptz,
  p_raw jsonb,
  p_lanes jsonb
)
returns table (account_id uuid, created boolean)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
  v_account uuid;
  v_created boolean := false;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select a.id into v_account from public.accounts a where a.user_id = v_user and a.tag = p_tag;

  if v_account is null then
    insert into public.accounts (user_id, tag, nickname, th_level, builder_count, last_export_at, raw_export)
    values (v_user, p_tag, p_tag, p_th_level, p_builder_count, p_exported_at, p_raw)
    returning id into v_account;
    v_created := true;
  else
    update public.accounts a
       set th_level = p_th_level,
           builder_count = case when a.builder_count_manual then a.builder_count
                                else greatest(a.builder_count, p_builder_count) end,
           last_export_at = p_exported_at,
           raw_export = p_raw
     where a.id = v_account;
  end if;

  insert into public.lanes as l (account_id, kind, slot, current_item_id, current_from_level, finish_at, flags)
  select v_account, x.kind, x.slot, x.current_item_id, x.current_from_level, x.finish_at, coalesce(x.flags, '{}'::jsonb)
    from jsonb_to_recordset(p_lanes) as x(kind text, slot int, current_item_id int, current_from_level int,
                                          finish_at timestamptz, flags jsonb)
  on conflict (account_id, kind, slot) do update
     set current_item_id = excluded.current_item_id,
         current_from_level = excluded.current_from_level,
         finish_at = excluded.finish_at,
         flags = excluded.flags;

  -- Lanes that exist but aren't in this export become idle (never deleted).
  update public.lanes l
     set current_item_id = null, current_from_level = null, finish_at = null, flags = '{}'::jsonb
   where l.account_id = v_account
     and not exists (
       select 1 from jsonb_to_recordset(p_lanes) as x(kind text, slot int)
        where x.kind = l.kind and x.slot = l.slot
     );

  return query select v_account, v_created;
end;
$$;

-- Append to a lane's queue. Locks the account so the per-lane and per-copy limits hold under
-- concurrent clicks. p_max_copies comes from the server action, which reads the stored export.
create function public.add_queue_item(
  p_lane_id uuid,
  p_item_id int,
  p_target_level int,
  p_resource text,
  p_cost bigint,
  p_duration_sec int,
  p_max_copies int
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_account uuid;
  v_id uuid;
begin
  select a.id into v_account
    from public.lanes l join public.accounts a on a.id = l.account_id
   where l.id = p_lane_id and l.kind <> 'helper'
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

-- p_ids must be exactly the lane's queued items, in their new order.
create function public.reorder_queue(p_lane_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_account uuid;
begin
  select a.id into v_account
    from public.lanes l join public.accounts a on a.id = l.account_id
   where l.id = p_lane_id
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

-- Lanes only come from imports, so raising the count has to create the idle ones.
create function public.set_builder_count(p_account_id uuid, p_count int)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.accounts a
     set builder_count = p_count, builder_count_manual = true
   where a.id = p_account_id;
  if not found then
    raise exception 'account_not_found';
  end if;
  insert into public.lanes (account_id, kind, slot)
  select p_account_id, 'builder', s from generate_series(1, p_count) as s
  on conflict (account_id, kind, slot) do nothing;
end;
$$;

revoke all on function public.add_queue_item(uuid, int, int, text, bigint, int, int) from public, anon;
revoke all on function public.reorder_queue(uuid, uuid[]) from public, anon;
revoke all on function public.set_builder_count(uuid, int) from public, anon;
grant execute on function public.add_queue_item(uuid, int, int, text, bigint, int, int) to authenticated;
grant execute on function public.reorder_queue(uuid, uuid[]) to authenticated;
grant execute on function public.set_builder_count(uuid, int) to authenticated;
