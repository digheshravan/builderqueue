create function public.loot_plan_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.lanes set reminder_revision=reminder_revision
    where account_id=coalesce(new.account_id,old.account_id);
  return null;
end;
$$;
create trigger loot_plan_changed after insert or update or delete on public.loot
for each row execute function public.loot_plan_changed();

-- A queue change can affect spending on every lane in the same account.
create or replace function public.queue_reminders_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.lanes set reminder_revision=reminder_revision where account_id in
    (select account_id from public.lanes where id in (
      case when tg_op <> 'INSERT' then old.lane_id end,
      case when tg_op <> 'DELETE' then new.lane_id end));
  return null;
end;
$$;

-- Only scheduling changes invalidate sibling forecasts. Revision-only updates
-- do not fire this trigger.
create function public.lane_forecast_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.lanes set reminder_revision=reminder_revision
    where account_id=new.account_id and id<>new.id;
  return null;
end;
$$;
create trigger lane_forecast_changed after update of finish_at on public.lanes
for each row when (old.finish_at is distinct from new.finish_at)
execute function public.lane_forecast_changed();
