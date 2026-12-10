-- Builder Base research gets its own lane: the Star Laboratory (lane kind 'bb_lab').
-- Existing accounts get the lane on their next import, which rebuilds lanes from the export.
alter table public.lanes drop constraint lanes_kind_check;
alter table public.lanes add constraint lanes_kind_check
  check (kind in ('builder', 'lab', 'pet', 'bb_builder', 'bb_lab', 'helper'));

alter table public.profiles drop constraint profiles_warn_kinds_check;
alter table public.profiles add constraint profiles_warn_kinds_check
  check (warn_kinds <@ array['lab', 'pet', 'bb_builder', 'bb_lab']::text[]);
