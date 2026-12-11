-- The event (goblin) builder: a home job the export flags `extra: true` gets its own lane kind,
-- shown as "Builder 7" for information only. Main home builders are at most six
-- (five Builder's Huts plus B.O.B.'s hut); the event builder was counted as a seventh before.
alter table public.lanes drop constraint lanes_kind_check;
alter table public.lanes add constraint lanes_kind_check
  check (kind in ('builder', 'goblin', 'lab', 'pet', 'bb_builder', 'bb_lab', 'helper'));

update public.accounts set builder_count = 6 where builder_count > 6;
alter table public.accounts drop constraint accounts_builder_count_check;
alter table public.accounts add constraint accounts_builder_count_check
  check (builder_count between 0 and 6);
