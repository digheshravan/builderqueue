alter table public.accounts add column coc_verified_at timestamptz;
-- A marker belongs to an account and its tag. Replacing the tag clears the marker.
create function public.clear_coc_verification() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.tag is distinct from old.tag then new.coc_verified_at := null; end if;
  return new;
end;
$$;
create trigger clear_coc_verification before update of tag on public.accounts
for each row execute function public.clear_coc_verification();

-- Preserve current account editing privileges while restricting verification to the worker.
revoke insert,update on public.accounts from authenticated;
grant insert (id,user_id,tag,nickname,th_level,builder_count,bb_builder_count,last_export_at,raw_export,created_at,builder_count_manual),
  update (id,user_id,tag,nickname,th_level,builder_count,bb_builder_count,last_export_at,raw_export,created_at,builder_count_manual)
  on public.accounts to authenticated;

create table public.coc_profile_cache (
  tag text primary key check (tag ~ '^#[0-9A-Z]{3,15}$'),
  profile jsonb,
  fetched_at timestamptz,
  refresh_after timestamptz not null default '-infinity',
  constraint coc_profile_fetch_time check ((profile is null) = (fetched_at is null))
);
alter table public.coc_profile_cache enable row level security;
revoke all on public.coc_profile_cache from public,anon,authenticated;

-- A short database lease coalesces refreshes. A failed fetch backs off without erasing stale data.
create function public.claim_coc_profile_refresh(p_tag text,p_now timestamptz) returns boolean
language sql set search_path='' as $$
  with claimed as (
    insert into public.coc_profile_cache as c (tag,refresh_after)
      values (p_tag,p_now+interval '15 seconds')
    on conflict (tag) do update set refresh_after=excluded.refresh_after
      where c.refresh_after<=p_now and (c.fetched_at is null or c.fetched_at<=p_now-interval '10 minutes')
    returning tag
  ) select exists(select from claimed);
$$;
revoke all on function public.claim_coc_profile_refresh(text,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_coc_profile_refresh(text,timestamptz) to service_role;

create table public.coc_verify_limits (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  window_started timestamptz not null,
  attempts integer not null check (attempts between 1 and 5)
);
alter table public.coc_verify_limits enable row level security;
revoke all on public.coc_verify_limits from public,anon,authenticated;

create function public.claim_coc_verification(p_user uuid) returns boolean
language sql set search_path='' as $$
  with attempt as (
    insert into public.coc_verify_limits as v (user_id,window_started,attempts) values (p_user,now(),1)
    on conflict (user_id) do update
      set window_started=case when v.window_started<=now()-interval '1 minute' then now() else v.window_started end,
          attempts=case when v.window_started<=now()-interval '1 minute' then 1 else v.attempts+1 end
      where v.window_started<=now()-interval '1 minute' or v.attempts<5
    returning user_id
  ) select exists(select from attempt);
$$;
revoke all on function public.claim_coc_verification(uuid) from public,anon,authenticated;
grant execute on function public.claim_coc_verification(uuid) to service_role;
