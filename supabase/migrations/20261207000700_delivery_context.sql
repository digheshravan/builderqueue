create function public.telegram_delivery_context(p_id uuid,p_token uuid)
returns table(chat_id bigint,timezone text,nickname text,multi boolean)
language sql stable security invoker set search_path='' as $$
  select p.telegram_chat_id,p.timezone,a.nickname,
    exists(select from public.accounts b where b.user_id=a.user_id and b.id<>a.id)
  from public.reminders r join public.lanes l on l.id=r.lane_id and l.account_id=r.account_id
  join public.accounts a on a.id=r.account_id join public.profiles p on p.user_id=a.user_id
  where r.id=p_id and r.claim_token=p_token and r.lease_until>now() and not l.reminders_dirty
    and r.status in ('pending','snoozed') and not p.quiet and p.telegram_chat_id is not null;
$$;
revoke all on function public.telegram_delivery_context(uuid,uuid) from public,anon,authenticated;
grant execute on function public.telegram_delivery_context(uuid,uuid) to service_role;
