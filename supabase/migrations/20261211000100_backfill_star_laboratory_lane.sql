-- Existing accounts get their Star Laboratory lane now instead of on their next import.
-- Research already running in the saved export (a units2 entry with a timer) fills the lane,
-- finishing at export timestamp + timer, as an import would.
insert into public.lanes (account_id, kind, slot, current_item_id, current_from_level, finish_at)
select
  a.id,
  'bb_lab',
  1,
  (job->>'data')::int,
  (job->>'lvl')::int,
  to_timestamp((a.raw_export->>'timestamp')::bigint + (job->>'timer')::bigint)
from public.accounts a
left join lateral (
  select u as job
  from jsonb_array_elements(
    case when jsonb_typeof(a.raw_export->'units2') = 'array' then a.raw_export->'units2' end
  ) u
  where u ? 'timer'
  limit 1
) running on true
where not exists (
  select 1 from public.lanes l where l.account_id = a.id and l.kind = 'bb_lab'
);
