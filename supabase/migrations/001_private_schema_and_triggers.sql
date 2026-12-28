-- Phase 2 Migration 001: Private schema & shared utility functions
-- Target project: Fredna Dental Systems (thmdfhzcnzjgqqkvzmxb)
-- Scope: Strictly existing mounted ERP & Salesman Mobile UI modules.

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;

-- Keep updated_at consistent on mutable tables
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Indian Financial Year label (Apr 1 - Mar 31), e.g., 2026-04-01 -> '2026-27'
create or replace function private.get_financial_year(p_date date)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_date) >= 4 then
      extract(year from p_date)::int::text || '-' || right((extract(year from p_date)::int + 1)::text, 2)
    else
      (extract(year from p_date)::int - 1)::text || '-' || right(extract(year from p_date)::int::text, 2)
  end;
$$;

revoke execute on function private.set_updated_at() from public, anon, authenticated;
revoke execute on function private.get_financial_year(date) from public, anon;
grant execute on function private.get_financial_year(date) to authenticated;
