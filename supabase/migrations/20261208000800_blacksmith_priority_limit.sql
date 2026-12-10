-- Completed priorities remain stored so import undo can restore them.
create function public.guard_blacksmith_priority_limit() returns trigger
language plpgsql set search_path = '' as $$
declare
  equipment jsonb;
  previous_priorities jsonb := '[]'::jsonb;
  previous_active integer;
  new_active integer;
begin
  select case
    when jsonb_typeof(raw_export->'equipment') = 'array' then raw_export->'equipment'
    else '[]'::jsonb
  end into equipment from public.accounts where id = new.account_id;

  if tg_op = 'UPDATE' then
    previous_priorities := old.priorities;
  end if;

  select count(*) filter (where candidate.version = 'old'),
         count(*) filter (where candidate.version = 'new')
    into previous_active, new_active
    from (
      select 'old' as version, priority from jsonb_array_elements(previous_priorities) as priority
      union all
      select 'new', priority from jsonb_array_elements(new.priorities) as priority
    ) candidate
    where not exists (
      select 1 from jsonb_array_elements(equipment) as item
      where item->>'data' = candidate.priority->>'id'
        and case when item->>'lvl' ~ '^[0-9]{1,9}$' then (item->>'lvl')::integer end
          >= (candidate.priority->>'target')::integer
    );

  -- Existing oversized lists remain editable, but cannot grow.
  if new_active > greatest(5, previous_active) then
    raise exception 'blacksmith_priority_limit';
  end if;
  return new;
end;
$$;

create trigger guard_blacksmith_priority_limit
  before insert or update of priorities on public.blacksmith_plans
  for each row execute function public.guard_blacksmith_priority_limit();
