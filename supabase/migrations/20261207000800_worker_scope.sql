-- Auth deletes cascade through queues under supabase_auth_admin. Invalidate only
-- the parent lanes named by the changed rows, including during cascaded deletion.
alter function public.queue_reminders_changed() security definer;
revoke all on function public.queue_reminders_changed() from public,anon,authenticated;

-- Permit targeted draining and isolated integration verification for one owner.
drop function public.claim_telegram_reminder();
create function public.claim_telegram_reminder(p_user uuid default null) returns setof public.reminders
language sql security invoker set search_path = '' as $$
  with candidate as (
    select r.id from public.reminders r
    join public.lanes l on l.id=r.lane_id and l.account_id=r.account_id
    join public.accounts a on a.id=l.account_id
    join public.profiles p on p.user_id=a.user_id
    where (p_user is null or a.user_id=p_user) and r.status in ('pending','snoozed') and r.send_at<=now()
      and (r.retry_at is null or r.retry_at<=now())
      and (r.lease_until is null or r.lease_until<=now())
      and not l.reminders_dirty and not p.quiet and p.telegram_chat_id is not null
    order by r.send_at,r.id limit 1 for update of l,r skip locked
  )
  update public.reminders r set claim_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',
    attempts=attempts+1 from candidate where r.id=candidate.id returning r.*;
$$;

revoke all on function public.claim_telegram_reminder(uuid) from public,anon,authenticated;
grant execute on function public.claim_telegram_reminder(uuid) to service_role;
