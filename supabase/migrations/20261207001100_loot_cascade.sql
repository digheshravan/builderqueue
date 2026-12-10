-- Auth cascades run under a role without lane write privileges.
alter function public.loot_plan_changed() security definer;
revoke all on function public.loot_plan_changed() from public,anon,authenticated;
