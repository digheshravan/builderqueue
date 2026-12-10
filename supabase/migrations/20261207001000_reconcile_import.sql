alter table public.lanes add column confirmed_at timestamptz;
create function public.record_lane_confirmation() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists (select from public.queue_items q where q.lane_id=new.id and q.status='started'
    and q.item_id=new.current_item_id and q.target_level=new.current_from_level+1
    and new.finish_at=date_trunc('second',now())+make_interval(secs=>q.duration_sec)) then
    new.confirmed_at=now();
  else
    new.confirmed_at=null;
  end if;
  return new;
end;
$$;
create trigger record_lane_confirmation before update of finish_at on public.lanes
for each row when (old.finish_at is distinct from new.finish_at)
execute function public.record_lane_confirmation();

create function public.reconcile_import(p_tag text,p_th int,p_count int,p_at timestamptz,
  p_raw jsonb,p_lanes jsonb,p_snapshot jsonb,p_started uuid[])
returns table(account_id uuid,created boolean,outcome text)
language plpgsql security invoker set search_path='' as $$
declare
  existing public.accounts;
  snapshot jsonb;
  applied record;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat(auth.uid(),':',p_tag),0));
  select * into existing from public.accounts where user_id=auth.uid() and tag=p_tag for update;
  if existing.last_export_at>p_at then return query select existing.id,false,'older'::text; return; end if;
  if existing.last_export_at=p_at then
    return query select existing.id,false,case when existing.raw_export=p_raw then 'replay' else 'same_time' end;
    return;
  end if;
  perform 1 from public.lanes where lanes.account_id=existing.id order by id for update;
  select coalesce(jsonb_object_agg(id,reminder_revision),'{}') into snapshot
    from public.lanes where lanes.account_id=existing.id;
  if snapshot<>p_snapshot then return query select existing.id,false,'retry'::text; return; end if;
  select * into strict applied from public.apply_import(p_tag,p_th,p_count,p_at,p_raw,p_lanes);
  update public.queue_items q set status='started' where q.id=any(p_started) and q.status='queued'
    and exists(select from public.lanes l where l.id=q.lane_id and l.account_id=applied.account_id);
  return query select applied.account_id,applied.created,'applied'::text;
end;
$$;
revoke all on function public.reconcile_import(text,int,int,timestamptz,jsonb,jsonb,jsonb,uuid[]) from public,anon;
grant execute on function public.reconcile_import(text,int,int,timestamptz,jsonb,jsonb,jsonb,uuid[]) to authenticated;
