-- Queue regeneration through the existing revision trigger before the next delivery.
update public.lanes l set reminder_revision = reminder_revision
where exists (
  select 1 from public.reminders r
  where r.lane_id = l.id and r.type = 'warn' and r.status in ('pending', 'snoozed')
    and r.payload ->> 'loot' is not null
);
