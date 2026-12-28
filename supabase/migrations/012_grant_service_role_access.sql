-- Migration 012: Grant server-side service_role access to public tables and sequences
-- Fixes Edge Functions (e.g. admin-manage-user) failing with permission denied when querying
-- public.profiles / public.roles / public.salesman_customer_assignments.
-- Zero access is granted to anon; authenticated RBAC/RLS remains unchanged.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
