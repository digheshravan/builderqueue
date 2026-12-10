-- A player may enter one currency at a time. Preserve explicit zero balances.
alter table public.loot
  alter column gold drop not null,
  alter column gold drop default,
  alter column elixir drop not null,
  alter column elixir drop default,
  alter column dark drop not null,
  alter column dark drop default;
