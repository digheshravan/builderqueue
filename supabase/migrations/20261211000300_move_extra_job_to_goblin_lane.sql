-- One-time conversion for accounts imported before the goblin lane existed. Their event-builder
-- job (flags.extra) sits on a builder lane, and hut jobs can sit above slot 6. Re-importing the
-- same export is a replay and rewrites nothing, so convert the saved lanes here.
-- Lane updates mark reminders dirty (lane_reminders_changed), so the worker rebuilds them.

-- 1. The `extra` job becomes Builder 7, the goblin lane.
insert into public.lanes (account_id, kind, slot, current_item_id, current_from_level, finish_at, flags)
select distinct on (account_id)
       account_id, 'goblin', 1, current_item_id, current_from_level, finish_at, flags
  from public.lanes
 where kind = 'builder' and flags ->> 'extra' = 'true' and current_item_id is not null
 order by account_id, finish_at
on conflict (account_id, kind, slot) do update
   set current_item_id = excluded.current_item_id,
       current_from_level = excluded.current_from_level,
       finish_at = excluded.finish_at,
       flags = excluded.flags;

update public.lanes
   set current_item_id = null, current_from_level = null, finish_at = null, flags = '{}'::jsonb
 where kind = 'builder' and flags ->> 'extra' = 'true';

-- 2. Main builders are at most six: move a hut job above slot 6 into the lowest free slot.
-- Lanes with queued items keep their job, so a plan never separates from its builder.
do $$
declare
  hi public.lanes;
  lo public.lanes;
begin
  for hi in
    select l.* from public.lanes l
     where l.kind = 'builder' and l.slot > 6 and l.current_item_id is not null
       and not exists (select from public.queue_items q where q.lane_id = l.id and q.status = 'queued')
     order by l.account_id, l.slot
  loop
    select l.* into lo from public.lanes l
     where l.account_id = hi.account_id and l.kind = 'builder' and l.slot <= 6
       and l.current_item_id is null
       and not exists (select from public.queue_items q where q.lane_id = l.id and q.status = 'queued')
     order by l.slot
     limit 1;
    if not found then
      continue;
    end if;
    update public.lanes
       set current_item_id = hi.current_item_id, current_from_level = hi.current_from_level,
           finish_at = hi.finish_at, flags = hi.flags
     where id = lo.id;
    update public.lanes
       set current_item_id = null, current_from_level = null, finish_at = null, flags = '{}'::jsonb
     where id = hi.id;
  end loop;
end;
$$;
