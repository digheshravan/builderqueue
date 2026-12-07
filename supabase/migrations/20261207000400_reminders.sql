alter table public.profiles add column warn_kinds text[] not null default '{}'
  check (warn_kinds <@ array['lab','pet','bb_builder']::text[]);
grant update (warn_kinds) on public.profiles to authenticated;
alter table public.reminders
  add column snooze_count integer not null default 0 check (snooze_count between 0 and 3),
  add column occurrence text,
  add unique (lane_id, occurrence, type);

-- Revision and dirty flag travel with each mutation, including a failed follow-up refresh.
alter table public.lanes
  add column reminder_revision bigint not null default 0,
  add column reminders_dirty boolean not null default true;

create function public.bump_reminder_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.reminder_revision := old.reminder_revision + 1;
  new.reminders_dirty := true;
  return new;
end;
$$;
create trigger lane_reminders_changed before update of current_item_id, current_from_level,
  finish_at, kind, slot, reminder_revision on public.lanes for each row
  execute function public.bump_reminder_revision();

create function public.queue_reminders_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    update public.lanes set reminder_revision = reminder_revision where id = old.lane_id;
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and old.lane_id <> new.lane_id) then
    update public.lanes set reminder_revision = reminder_revision where id = new.lane_id;
  end if;
  return null;
end;
$$;
create trigger queue_reminders_changed after insert or update or delete on public.queue_items
  for each row execute function public.queue_reminders_changed();

create function public.settings_reminders_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'profiles' then
    update public.lanes set reminder_revision = reminder_revision where account_id in
      (select id from public.accounts where user_id = new.user_id);
  else
    update public.lanes set reminder_revision = reminder_revision where account_id = new.id;
  end if;
  return null;
end;
$$;
create trigger profile_reminders_changed after update of timezone, sleep_start, sleep_end,
  wake_buffer_min, warn_hours, warn_kinds, quiet on public.profiles for each row
  execute function public.settings_reminders_changed();
create trigger count_reminders_changed after update of builder_count on public.accounts
  for each row execute function public.settings_reminders_changed();

create function public.replace_lane_reminders(p_lane uuid, p_revision bigint, p_rows jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  lane public.lanes;
  candidate record;
  existing public.reminders;
begin
  select * into strict lane from public.lanes where id = p_lane for update;
  if lane.reminder_revision <> p_revision then return false; end if;

  -- Keep delivery history. Remove vanished pending events, including orphaned queue references.
  delete from public.reminders r where lane_id = p_lane and status = 'pending'
    and not exists (select from jsonb_array_elements(p_rows) d
      where d->>'occurrence' = r.occurrence and d->>'type' = r.type);
  update public.reminders r set status = 'cancelled' where lane_id = p_lane and status = 'snoozed'
    and not exists (select from jsonb_array_elements(p_rows) d
      where d->>'occurrence' = r.occurrence and d->>'type' = r.type);

  for candidate in select * from jsonb_to_recordset(p_rows) as d(
    occurrence text, type text, due_at timestamptz, send_at timestamptz, payload jsonb,
    queue_item_id uuid, existing_only boolean)
  loop
    select * into existing from public.reminders where lane_id = p_lane
      and occurrence = candidate.occurrence and type = candidate.type for update;
    if found then
      if existing.status in ('sent','cancelled') then continue; end if;
      if existing.status = 'snoozed' then
        update public.reminders set payload = candidate.payload, queue_item_id = candidate.queue_item_id
          where id = existing.id;
        continue;
      end if;
      delete from public.reminders where id = existing.id;
    elsif candidate.existing_only then continue;
    end if;
    insert into public.reminders(account_id,lane_id,queue_item_id,type,occurrence,due_at,send_at,payload)
      values(lane.account_id,p_lane,candidate.queue_item_id,candidate.type,candidate.occurrence,
        candidate.due_at,candidate.send_at,candidate.payload);
  end loop;
  update public.lanes set reminders_dirty = false where id = p_lane;
  return true;
end;
$$;
revoke all on function public.replace_lane_reminders(uuid,bigint,jsonb) from public;
grant execute on function public.replace_lane_reminders(uuid,bigint,jsonb) to authenticated, service_role;
