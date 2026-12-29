-- Migration 013: Comprehensive Security Hardening
-- Applied cleanly to project thmdfhzcnzjgqqkvzmxb (no existing data modified).
-- 1. Lock down public.rls_auto_enable() from anon/authenticated Data API execution.
-- 2. Enforce file_size_limit (10 MB) and allowed_mime_types on storage buckets.
-- 3. Add private validation helpers (control chars & dangerous HTML/script markup).
-- 4. Add NOT VALID CHECK constraints on key text columns to enforce backend
--    length and markup validation on all new/updated rows without altering existing data.

-- 1. Fix advisor lint: anon_security_definer_function_executable
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- 2. Restrict Storage bucket sizes and MIME types (no HTML, SVG, JS, executables)
update storage.buckets
set
  file_size_limit = 10485760, -- 10 MB
  allowed_mime_types = array[
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'application/csv',
    'text/plain'
  ]
where id = 'imports';

update storage.buckets
set
  file_size_limit = 20971520, -- 20 MB
  allowed_mime_types = array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'application/xml',
    'text/xml',
    'application/json',
    'text/plain'
  ]
where id = 'exports';

-- 3. Private text-safety helper functions (non-exposed schema)
create or replace function private.is_safe_text(p_text text, p_max_len int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_text is null
    or (
      char_length(p_text) <= p_max_len
      and p_text !~ E'[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]'
      and p_text !~* '<[[:space:]]*/?[[:space:]]*(script|iframe|object|embed|svg|math|img|link|style|meta|base|form|input|button|a|div|span)\y[^>]*>'
      and p_text !~* '\yon[a-z]+[[:space:]]*='
      and p_text !~* '\y(javascript|vbscript|data[[:space:]]*:[[:space:]]*text/html)[[:space:]]*:'
    );
$$;

revoke execute on function private.is_safe_text(text, int) from public, anon;
grant execute on function private.is_safe_text(text, int) to authenticated;

-- 4. Backend CHECK constraints (NOT VALID so legacy rows are preserved untouched;
--    enforced strictly on every INSERT and UPDATE going forward)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_profiles_safe_fields') then
    alter table public.profiles
      add constraint chk_profiles_safe_fields
      check (
        private.is_safe_text(full_name, 100)
        and private.is_safe_text(email, 254)
        and private.is_safe_text(username, 60)
        and private.is_safe_text(department, 80)
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_customers_safe_fields') then
    alter table public.customers
      add constraint chk_customers_safe_fields
      check (
        private.is_safe_text(name, 150)
        and private.is_safe_text(email, 254)
        and private.is_safe_text(billing_address, 250)
        and private.is_safe_text(city, 100)
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_suppliers_safe_fields') then
    alter table public.suppliers
      add constraint chk_suppliers_safe_fields
      check (
        private.is_safe_text(name, 150)
        and private.is_safe_text(email, 254)
        and private.is_safe_text(address, 250)
        and private.is_safe_text(city, 100)
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_products_safe_fields') then
    alter table public.products
      add constraint chk_products_safe_fields
      check (
        private.is_safe_text(sku, 50)
        and private.is_safe_text(name, 150)
        and private.is_safe_text(description, 1000)
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_sg_orders_safe_fields') then
    alter table public.surgical_guide_orders
      add constraint chk_sg_orders_safe_fields
      check (
        private.is_safe_text(product_description, 250)
        and private.is_safe_text(patient_name, 100)
        and private.is_safe_text(doctor_name, 100)
        and private.is_safe_text(notes, 1000)
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_sales_orders_safe_fields') then
    alter table public.sales_orders
      add constraint chk_sales_orders_safe_fields
      check (private.is_safe_text(notes, 1000)) not valid;
  end if;
end $$;
