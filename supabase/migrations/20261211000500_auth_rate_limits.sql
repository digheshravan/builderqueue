-- Security review H2: app-side limits for sign-in, sign-up, email codes and password reset.
-- Every auth call runs on the web server, so Supabase only sees the server's IP. The web server
-- records each attempt here, keyed by a hash of the visitor's IP or the email address, and
-- refuses once a key passes its limit. Keys are SHA-256 hashes, never raw IPs or emails.
-- Only the service role (web server) can use this; signed-in and logged-out users can't.

create table public.auth_attempts (
  id bigint generated always as identity primary key,
  bucket text not null check (char_length(bucket) <= 200),
  at timestamptz not null default now()
);

create index auth_attempts_bucket_at on public.auth_attempts (bucket, at);

alter table public.auth_attempts enable row level security;
revoke all on public.auth_attempts from public, anon, authenticated;

-- Records one attempt for p_bucket and returns true, or returns false without recording it when
-- p_bucket already has p_max attempts in the last p_window_sec seconds. Old rows for the bucket
-- are deleted on the way, and an advisory lock keeps parallel calls for one bucket in order.
create or replace function public.auth_rate_check(p_bucket text, p_max int, p_window_sec int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_max < 1 or p_window_sec < 1 or p_window_sec > 86400 then
    raise exception 'bad_rate_limit';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 0));
  delete from public.auth_attempts
    where bucket = p_bucket and at < now() - make_interval(secs => p_window_sec);
  select count(*) into v_count from public.auth_attempts where bucket = p_bucket;
  if v_count >= p_max then
    return false;
  end if;
  insert into public.auth_attempts (bucket) values (p_bucket);
  return true;
end;
$$;

revoke execute on function public.auth_rate_check(text, int, int) from public, anon, authenticated;
grant execute on function public.auth_rate_check(text, int, int) to service_role;

-- Buckets that never come back still leave rows behind: clear anything older than a day.
create or replace function public.prune_auth_attempts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.auth_attempts where at < now() - interval '1 day';
  return null;
end;
$$;

revoke execute on function public.prune_auth_attempts() from public, anon, authenticated;

-- Runs on roughly one insert in fifty, so the cleanup cost stays small.
create trigger auth_attempts_prune
  after insert on public.auth_attempts
  for each row
  when (new.id % 50 = 0)
  execute function public.prune_auth_attempts();
