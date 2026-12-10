-- An owned village can still use its last profile while the home worker is offline.
create function public.read_coc_cached_profile(p_tag text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('status','unavailable','profile',c.profile,'fetchedAt',c.fetched_at,
    'verified',a.coc_verified_at is not null)
  from public.accounts a left join public.coc_profile_cache c on c.tag=a.tag
  where a.user_id=auth.uid() and a.tag=p_tag;
$$;

revoke all on function public.read_coc_cached_profile(text) from public,anon;
grant execute on function public.read_coc_cached_profile(text) to authenticated;
