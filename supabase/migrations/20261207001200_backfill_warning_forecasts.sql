-- Queue a one-off rebuild through the same core planner used for new warnings.
-- The worker repairs these lanes before it can claim any of their deliveries.
update public.lanes l set reminder_revision = reminder_revision
where exists (
  select from public.reminders r
  where r.lane_id = l.id and r.type = 'warn' and r.status = 'pending'
);
