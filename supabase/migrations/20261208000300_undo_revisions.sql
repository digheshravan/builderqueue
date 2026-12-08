create or replace function public.undo_village_import(p_user uuid, p_chat bigint, p_snapshot uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  snapshot public.import_undo;
  saved jsonb;
begin
  perform 1 from public.profiles where user_id=p_user and telegram_chat_id=p_chat for update;
  if not found then return false; end if;
  select * into snapshot from public.import_undo where id=p_snapshot and user_id=p_user;
  if not found then return false; end if;
  perform 1 from public.accounts where id=snapshot.account_id for update;
  perform 1 from public.lanes where account_id=snapshot.account_id order by id for update;
  perform 1 from public.reminders where account_id=snapshot.account_id order by id for update;
  perform 1 from public.import_undo where id=p_snapshot and expires_at>clock_timestamp() for update;
  if not found or public.village_import_state(snapshot.account_id) is distinct from snapshot.after_state then return false; end if;

  saved:=snapshot.before_state;
  if saved='null'::jsonb then
    delete from public.accounts where id=snapshot.account_id;
  else
    delete from public.reminders where account_id=snapshot.account_id;
    delete from public.lanes where account_id=snapshot.account_id;
    update public.accounts a set last_export_at=prior.last_export_at, raw_export=prior.raw_export,
      th_level=prior.th_level,builder_count=prior.builder_count
      from jsonb_populate_record(null::public.accounts,saved->'account') prior where a.id=snapshot.account_id;
    insert into public.lanes select * from jsonb_populate_recordset(null::public.lanes,saved->'lanes');
    update public.lanes l set reminder_revision=greatest(l.reminder_revision, post.reminder_revision)
      from jsonb_populate_recordset(null::public.lanes,snapshot.after_state->'lanes') post
      where l.id=post.id;
    insert into public.queue_items select * from jsonb_populate_recordset(null::public.queue_items,saved->'queue');
    insert into public.reminders select * from jsonb_populate_recordset(null::public.reminders,saved->'reminders');
    -- Queue triggers advance revisions during restore. Preserve monotonic revisions so a pre-Undo plan cannot commit.
    update public.lanes l set reminders_dirty=prior.reminders_dirty
      from jsonb_populate_recordset(null::public.lanes,saved->'lanes') prior where l.id=prior.id;
  end if;
  delete from public.import_undo where id=p_snapshot;
  return true;
end;
$$;
