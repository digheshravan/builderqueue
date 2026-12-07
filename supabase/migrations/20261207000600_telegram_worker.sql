alter table public.reminders
  add column claim_token uuid,
  add column lease_until timestamptz,
  add column retry_at timestamptz,
  add column attempts integer not null default 0;

-- The Phase 4 replacement deletes and reinserts pending rows. Defer it while
-- Telegram may still be sending one of this lane's messages.
alter function public.replace_lane_reminders(uuid,bigint,jsonb) rename to replace_unclaimed_reminders;
create function public.replace_lane_reminders(p_lane uuid,p_revision bigint,p_rows jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.lanes where id=p_lane for update;
  if exists(select from public.reminders where lane_id=p_lane and lease_until>now()) then
    update public.lanes set reminders_dirty=true where id=p_lane;
    return true;
  end if;
  return public.replace_unclaimed_reminders(p_lane,p_revision,p_rows);
end;
$$;
revoke all on function public.replace_lane_reminders(uuid,bigint,jsonb) from public, anon;
grant execute on function public.replace_lane_reminders(uuid,bigint,jsonb) to authenticated, service_role;

-- Claim one at a time so a slow Telegram response never exhausts a whole batch's leases.
create function public.claim_telegram_reminder() returns setof public.reminders
language sql security invoker set search_path = '' as $$
  with candidate as (
    select r.id from public.reminders r
    join public.lanes l on l.id=r.lane_id and l.account_id=r.account_id
    join public.accounts a on a.id=l.account_id
    join public.profiles p on p.user_id=a.user_id
    where r.status in ('pending','snoozed') and r.send_at<=now()
      and (r.retry_at is null or r.retry_at<=now())
      and (r.lease_until is null or r.lease_until<=now())
      and not l.reminders_dirty and not p.quiet and p.telegram_chat_id is not null
    order by r.send_at,r.id limit 1 for update of l,r skip locked
  )
  update public.reminders r set claim_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',
    attempts=attempts+1 from candidate where r.id=candidate.id returning r.*;
$$;

create table public.telegram_callbacks (
  callback_id text primary key, chat_id bigint not null, message_id bigint not null,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  result jsonb not null, edited boolean not null default false,
  unique(chat_id,message_id)
);
alter table public.telegram_callbacks enable row level security;
revoke all on public.telegram_callbacks from anon,authenticated;
grant select,insert,update,delete on public.telegram_callbacks to service_role;

create function public.apply_telegram_button(p_chat bigint,p_message bigint,p_callback text,
  p_action text,p_reminder uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  r public.reminders;
  l public.lanes;
  head public.queue_items;
  owner public.profiles;
  result jsonb;
  until_at timestamptz;
begin
  select * into owner from public.profiles where telegram_chat_id=p_chat for update;
  if not found then return null; end if;
  select c.result into result from public.telegram_callbacks c where c.chat_id=p_chat and c.message_id=p_message;
  if found then return result; end if;

  select lanes.* into l from public.lanes join public.accounts a on a.id=lanes.account_id
    join public.reminders rem on rem.lane_id=lanes.id and rem.account_id=a.id
    where rem.id=p_reminder and a.user_id=owner.user_id for update of a,lanes;
  if not found then return null; end if;
  select * into r from public.reminders where id=p_reminder for update;
  if r.status is distinct from 'sent' or r.type <> 'free'
    or r.telegram_message_id is distinct from p_message or l.finish_at is distinct from r.due_at
    or l.finish_at>now() or l.reminders_dirty
    or r.occurrence is distinct from concat(l.current_item_id,'/',l.current_from_level,'/',trim_scale(extract(epoch from l.finish_at)))
    then return null; end if;
  select * into head from public.queue_items where lane_id=l.id and status='queued'
    order by position,id limit 1 for update;
  if (r.payload->'next'->>'id') is distinct from head.id::text then return null; end if;

  if p_action='snooze' and r.snooze_count<3 then
    until_at := now()+interval '1 hour';
    update public.reminders set status='snoozed',send_at=until_at,snooze_count=snooze_count+1,
      retry_at=null,attempts=0 where id=r.id;
  elsif p_action='started' and head.id is not null then
    until_at := date_trunc('second',now())+make_interval(secs=>head.duration_sec);
    update public.queue_items set status='started' where id=head.id;
    update public.lanes set current_item_id=head.item_id,current_from_level=head.target_level-1,
      finish_at=until_at,flags='{}' where id=l.id;
  elsif p_action='skip' and head.id is not null then
    update public.queue_items set position=(select max(position)+1 from public.queue_items
      where lane_id=l.id and status='queued') where id=head.id
      and exists(select from public.queue_items where lane_id=l.id and status='queued' and id<>head.id);
  else return null;
  end if;
  result := jsonb_build_object('action',p_action,'until',until_at,'item',head.item_id,
    'level',head.target_level,'lane',l.id,'timezone',owner.timezone);
  insert into public.telegram_callbacks(callback_id,chat_id,message_id,user_id,result)
    values(p_callback,p_chat,p_message,owner.user_id,result);
  return result;
end;
$$;

create function public.toggle_telegram_quiet(p_chat bigint) returns boolean
language sql security invoker set search_path = '' as $$
  update public.profiles set quiet=not quiet where telegram_chat_id=p_chat returning quiet;
$$;
revoke all on function public.claim_telegram_reminder(), public.apply_telegram_button(bigint,bigint,text,text,uuid),
  public.toggle_telegram_quiet(bigint) from public,anon,authenticated;
grant execute on function public.claim_telegram_reminder(), public.apply_telegram_button(bigint,bigint,text,text,uuid),
  public.toggle_telegram_quiet(bigint) to service_role;
