-- Atomic import of one parsed export (Phase 2). Runs as the caller (security invoker), so RLS applies.
-- New tag: create the account and its lanes. Existing tag: update the account and upsert lanes by
-- (kind, slot). Lanes are never deleted, so queue items survive until Phase 6 reconciliation.
create function public.apply_import(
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
           builder_count = greatest(a.builder_count, p_builder_count),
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

revoke all on function public.apply_import(text, int, int, timestamptz, jsonb, jsonb) from public, anon;
grant execute on function public.apply_import(text, int, int, timestamptz, jsonb, jsonb) to authenticated;
