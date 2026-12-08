create table public.blacksmith_plans (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  revision integer not null default 0,
  priorities jsonb not null default '[]'::jsonb
    check (jsonb_typeof(priorities) = 'array' and jsonb_array_length(priorities) <= 64),
  shiny integer check (shiny >= 0),
  glowy integer check (glowy >= 0),
  starry integer check (starry >= 0)
);

alter table public.blacksmith_plans enable row level security;
create policy blacksmith_plans_owner_select on public.blacksmith_plans for select to authenticated
  using (exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid()));
revoke all on public.blacksmith_plans from anon, authenticated;
grant select on public.blacksmith_plans to authenticated;

create function public.save_blacksmith_plan(
  p_account_id uuid, p_expected_revision integer, p_expected_export timestamptz,
  p_priorities jsonb, p_balances jsonb
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  actual_export timestamptz;
  saved_revision integer;
begin
  select a.last_export_at into actual_export from public.accounts a
    where a.id = p_account_id and a.user_id = auth.uid() for update;
  if not found then raise exception 'account_not_found'; end if;
  if actual_export is distinct from p_expected_export then raise exception 'blacksmith_changed'; end if;
  if p_priorities is null or jsonb_typeof(p_priorities) <> 'array'
     or jsonb_typeof(p_balances) is distinct from 'object' then raise exception 'bad_blacksmith_plan'; end if;
  if jsonb_array_length(p_priorities) > 64 or exists (
    select 1 from jsonb_array_elements(p_priorities) as entry
    where jsonb_typeof(entry->'id') is distinct from 'number'
      or jsonb_typeof(entry->'target') is distinct from 'number'
      or length(entry->>'id') <> 8
      or (entry->>'id') !~ '^90[0-9]{6}$'
      or (entry->>'target') !~ '^([2-9]|[1-9][0-9])$'
  ) or (select count(distinct entry->>'id') from jsonb_array_elements(p_priorities) as entry)
      <> jsonb_array_length(p_priorities) then raise exception 'bad_blacksmith_plan'; end if;

  insert into public.blacksmith_plans(account_id) values (p_account_id) on conflict do nothing;
  update public.blacksmith_plans
    set revision = revision + 1, priorities = p_priorities,
        shiny = (p_balances->>'shiny')::integer, glowy = (p_balances->>'glowy')::integer,
        starry = (p_balances->>'starry')::integer
    where account_id = p_account_id and revision = p_expected_revision
    returning revision into saved_revision;
  if not found then raise exception 'blacksmith_changed'; end if;
  return saved_revision;
end;
$$;
revoke all on function public.save_blacksmith_plan(uuid, integer, timestamptz, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_blacksmith_plan(uuid, integer, timestamptz, jsonb, jsonb)
  to authenticated;
