-- Per-upgrade completion reminder switch. Holds the job key (item/from_level/finish epoch)
-- the user muted; a new upgrade on the lane has a different key, so reminders turn back on.
alter table public.lanes add column reminders_muted_job text;

drop trigger lane_reminders_changed on public.lanes;
create trigger lane_reminders_changed before update of current_item_id, current_from_level,
  finish_at, kind, slot, reminder_revision, reminders_muted_job on public.lanes for each row
  execute function public.bump_reminder_revision();
