alter table public.profiles add column telegram_code_expires_at timestamptz,
  add unique (telegram_chat_id);

create function public.issue_telegram_link() returns text
language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text, '-', '');
begin
  update public.profiles set telegram_link_code = encode(sha256(convert_to(token,'UTF8')),'hex'),
    telegram_code_expires_at = now() + interval '10 minutes'
    where user_id = auth.uid() and telegram_chat_id is null;
  if not found then raise exception 'link_unavailable'; end if;
  return token;
end;
$$;

create function public.consume_telegram_link(p_token text, p_chat bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_chat is null or p_chat <= 0 then return false; end if;
  update public.profiles set telegram_chat_id = p_chat, telegram_link_code = null,
    telegram_code_expires_at = null
    where telegram_link_code = encode(sha256(convert_to(p_token,'UTF8')),'hex')
      and telegram_code_expires_at > now() and telegram_chat_id is null;
  return found;
exception when unique_violation then return false;
end;
$$;
revoke all on function public.issue_telegram_link() from public, anon, authenticated;
grant execute on function public.issue_telegram_link() to authenticated;
revoke all on function public.consume_telegram_link(text,bigint) from public, anon, authenticated;
grant execute on function public.consume_telegram_link(text,bigint) to service_role;
