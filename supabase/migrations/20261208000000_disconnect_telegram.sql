-- Use the signed-in identity. Chat IDs and link tokens remain read-only to clients.
create function public.disconnect_telegram() returns void
language sql security definer set search_path = '' as $$
  update public.profiles
    set telegram_chat_id = null, telegram_link_code = null, telegram_code_expires_at = null
    where user_id = auth.uid();
$$;

revoke all on function public.disconnect_telegram() from public, anon;
grant execute on function public.disconnect_telegram() to authenticated;
