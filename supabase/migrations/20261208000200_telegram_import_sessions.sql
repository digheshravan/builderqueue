create table public.telegram_import_attempts (
  chat_id bigint not null,
  message_id bigint not null,
  attempted_at timestamptz not null default clock_timestamp(),
  primary key (chat_id,message_id)
);
create index telegram_import_attempt_expiry on public.telegram_import_attempts(attempted_at);
alter table public.telegram_import_attempts enable row level security;
revoke all on public.telegram_import_attempts from public,anon,authenticated;
grant select,delete on public.telegram_import_attempts to service_role;

create function public.reserve_telegram_import(p_user uuid,p_chat bigint,p_message bigint)
returns text language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.profiles where user_id=p_user and telegram_chat_id=p_chat;
  if not found then return 'unlinked'; end if;
  perform pg_advisory_xact_lock(p_chat);
  if exists(select from public.telegram_import_attempts where chat_id=p_chat and message_id=p_message) then
    return 'duplicate';
  end if;
  if (select count(*) from public.telegram_import_attempts where chat_id=p_chat
    and attempted_at>clock_timestamp()-interval '1 hour')>=10 then return 'limit'; end if;
  insert into public.telegram_import_attempts(chat_id,message_id) values(p_chat,p_message);
  return 'accepted';
end;
$$;
revoke all on function public.reserve_telegram_import(uuid,bigint,bigint) from public,anon,authenticated;
grant execute on function public.reserve_telegram_import(uuid,bigint,bigint) to service_role;

create table public.telegram_import_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  chat_id bigint not null,
  message_id bigint,
  raw_text text check (octet_length(raw_text)<=1048576),
  result jsonb,
  expires_at timestamptz not null default (clock_timestamp()+interval '10 minutes'),
  expired_edit boolean not null default false
);
create index telegram_import_message_expiry on public.telegram_import_messages(expires_at);
alter table public.telegram_import_messages enable row level security;
revoke all on public.telegram_import_messages from public,anon,authenticated;
grant select,insert,update,delete on public.telegram_import_messages to service_role;
