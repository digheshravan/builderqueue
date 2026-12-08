create table public.import_undo (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  expires_at timestamptz not null default (clock_timestamp() + interval '10 minutes'),
  before_state jsonb not null,
  after_state jsonb not null
);
alter table public.import_undo enable row level security;
revoke all on public.import_undo from public, anon, authenticated;
grant select,delete on public.import_undo to service_role;
create index import_undo_expiry on public.import_undo(expires_at);

create function public.village_import_state(p_account uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'account', to_jsonb(a),
    'lanes', coalesce((select jsonb_agg(to_jsonb(l) order by l.id)
      from public.lanes l where l.account_id = a.id), '[]'),
    'queue', coalesce((select jsonb_agg(to_jsonb(q) order by q.id) from public.queue_items q
      join public.lanes l on l.id=q.lane_id where l.account_id=a.id), '[]'),
    'reminders', coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.reminders r
      where r.account_id=a.id), '[]'))
  from public.accounts a where a.id=p_account;
$$;
revoke all on function public.village_import_state(uuid) from public, anon, authenticated;

create function public.commit_village_import(
  p_user uuid, p_chat bigint, p_source text, p_confirmed boolean,
  p_tag text, p_at timestamptz, p_th int, p_count int, p_raw jsonb,
  p_lanes jsonb, p_revisions jsonb, p_started uuid[], p_reminders jsonb, p_settings jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  profile public.profiles;
  previous public.accounts;
  applied record;
  lane public.lanes;
  before_state jsonb;
  snapshot_id uuid;
  revisions jsonb;
  old_subject text := current_setting('request.jwt.claim.sub', true);
begin
  if p_user is null or not (
    (p_source='web' and auth.uid() is not distinct from p_user)
    or (p_source='telegram' and coalesce(auth.role(),'')='service_role' and p_chat is not null)
  ) then raise exception 'not authorized' using errcode='42501'; end if;
  select * into strict profile from public.profiles where user_id=p_user for update;
  if p_source='telegram' and profile.telegram_chat_id is distinct from p_chat then
    raise exception 'not linked' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(concat(p_user,':',p_tag),0));
  select * into previous from public.accounts where user_id=p_user and tag=p_tag for update;
  if previous.id is null and p_source='telegram' and not p_confirmed then
    return jsonb_build_object('outcome','confirm');
  end if;
  if previous.last_export_at>=p_at then
    return jsonb_build_object('id',previous.id,'nickname',previous.nickname,'last_export_at',previous.last_export_at,
      'outcome',case
        when previous.last_export_at>p_at then 'older'
        when p_source='telegram' or previous.raw_export=p_raw then 'replay'
        else 'same_time' end);
  end if;
  if jsonb_build_array(profile.timezone,profile.sleep_start,profile.sleep_end,profile.wake_buffer_min,
    profile.warn_hours,profile.warn_kinds) <> p_settings then
    return '{"outcome":"retry"}';
  end if;
  perform 1 from public.lanes where account_id=previous.id order by id for update;
  perform 1 from public.reminders where account_id=previous.id order by id for update;
  select coalesce(jsonb_object_agg(id,reminder_revision),'{}') into revisions
    from public.lanes where account_id=previous.id;
  if revisions<>p_revisions then return '{"outcome":"retry"}'; end if;
  if exists(select from public.reminders where account_id=previous.id and lease_until>clock_timestamp()) then
    return '{"outcome":"busy"}';
  end if;
  before_state:=coalesce(public.village_import_state(previous.id),'null');
  perform set_config('request.jwt.claim.sub',p_user::text,true);
  select * into strict applied from public.apply_import(p_tag,p_th,p_count,p_at,p_raw,p_lanes);
  perform set_config('request.jwt.claim.sub',coalesce(old_subject,''),true);
  update public.queue_items q set status='started' where q.id=any(p_started) and q.status='queued'
    and exists(select from public.lanes l where l.id=q.lane_id and l.account_id=applied.account_id);

  for lane in select * from public.lanes where account_id=applied.account_id loop
    update public.reminders r set status='cancelled' where r.lane_id=lane.id
      and r.status='pending' and r.type in ('warn','free')
      and not exists(select from jsonb_array_elements(coalesce(p_reminders->(lane.kind||':'||lane.slot),'[]')) x
        where x->>'occurrence'=r.occurrence and x->>'type'=r.type);
    if not public.replace_unclaimed_reminders(lane.id,lane.reminder_revision,
      coalesce(p_reminders->(lane.kind||':'||lane.slot),'[]')) then
      raise exception 'reminder plan changed' using errcode='40001';
    end if;
  end loop;

  insert into public.import_undo(user_id,account_id,before_state,after_state)
    values(p_user,applied.account_id,before_state,public.village_import_state(applied.account_id))
    returning id into snapshot_id;
  return jsonb_build_object('outcome','applied','id',applied.account_id,'created',applied.created,
    'nickname',coalesce(previous.nickname,p_tag),'snapshotId',snapshot_id);
end;
$$;
revoke all on function public.commit_village_import(uuid,bigint,text,boolean,text,timestamptz,int,int,jsonb,jsonb,jsonb,uuid[],jsonb,jsonb) from public,anon;
grant execute on function public.commit_village_import(uuid,bigint,text,boolean,text,timestamptz,int,int,jsonb,jsonb,jsonb,uuid[],jsonb,jsonb) to authenticated,service_role;

create function public.undo_village_import(p_user uuid, p_chat bigint, p_snapshot uuid)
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
revoke all on function public.undo_village_import(uuid,bigint,uuid) from public,anon,authenticated;
grant execute on function public.undo_village_import(uuid,bigint,uuid) to service_role;
