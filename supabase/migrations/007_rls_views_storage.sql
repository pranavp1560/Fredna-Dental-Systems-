-- Phase 2 Migration 007: Private RLS helpers, privileges, RLS policies (37 tables), views & storage buckets
-- Strictly follows Supabase Postgres best practices:
--   - No auth.role() (uses TO authenticated)
--   - (select auth.uid()) initPlan caching
--   - USING + WITH CHECK on every UPDATE policy
--   - No user_metadata in authz (uses live public.profiles + public.role_permissions)
--   - Helper functions live in non-exposed `private` schema with SET search_path = ''
--   - Views use WITH (security_invoker = true)
--   - anon role has zero access to ERP tables

-- ---------------------------------------------------------------------------
-- 1. Private authorization helper functions (not exposed via PostgREST)
-- ---------------------------------------------------------------------------

create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'Active'
  );
$$;

create or replace function private.is_main_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = (select auth.uid())
      and p.status = 'Active'
      and r.is_main_admin = true
  );
$$;

create or replace function private.is_erp_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'Active'
      and p.portal_access in ('erp', 'both')
  );
$$;

create or replace function private.has_permission(p_module text, p_action text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.roles r on r.id = p.role_id
    left join public.role_permissions rp
      on rp.role_id = r.id
     and rp.module_key = p_module
    where p.id = (select auth.uid())
      and p.status = 'Active'
      and (
        r.is_main_admin = true
        or case p_action
          when 'view' then coalesce(rp.can_view, false)
          when 'add' then coalesce(rp.can_add, false)
          when 'edit' then coalesce(rp.can_edit, false)
          when 'delete' then coalesce(rp.can_delete, false)
          when 'approve' then coalesce(rp.can_approve, false)
          when 'import' then coalesce(rp.can_import, false)
          when 'export' then coalesce(rp.can_export, false)
          when 'print' then coalesce(rp.can_print, false)
          when 'bulkPrint' then coalesce(rp.can_bulk_print, false)
          when 'generateInvoice' then coalesce(rp.can_generate_invoice, false)
          when 'special' then coalesce(rp.can_special, false)
          else false
        end
      )
  );
$$;

create or replace function private.is_assigned_customer(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.salesman_customer_assignments sca
      on sca.salesman_user_id = p.id
    where p.id = (select auth.uid())
      and p.status = 'Active'
      and p.portal_access in ('salesman', 'both')
      and sca.customer_id = p_customer_id
  );
$$;

create or replace function private.can_view_outstanding()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'Active'
      and p.can_view_outstanding = true
  );
$$;

-- Allow authenticated RLS evaluation to invoke private helpers (private schema is NOT exposed on Data API)
grant usage on schema private to authenticated;
revoke execute on function private.is_active_user() from public, anon;
revoke execute on function private.is_main_admin() from public, anon;
revoke execute on function private.is_erp_user() from public, anon;
revoke execute on function private.has_permission(text, text) from public, anon;
revoke execute on function private.is_assigned_customer(uuid) from public, anon;
revoke execute on function private.can_view_outstanding() from public, anon;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.is_main_admin() to authenticated;
grant execute on function private.is_erp_user() to authenticated;
grant execute on function private.has_permission(text, text) to authenticated;
grant execute on function private.is_assigned_customer(uuid) to authenticated;
grant execute on function private.can_view_outstanding() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Base Data API privileges (zero anon access; explicit authenticated grants)
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.roles,
  public.role_permissions,
  public.profiles,
  public.bank_accounts,
  public.organization_settings,
  public.warehouses,
  public.product_groups,
  public.product_subgroups,
  public.surgical_guide_products,
  public.products,
  public.customers,
  public.salesman_customer_assignments,
  public.suppliers,
  public.sales_orders,
  public.sales_order_items,
  public.surgical_guide_orders,
  public.sales_invoices,
  public.sales_invoice_items,
  public.purchase_invoices,
  public.purchase_invoice_items,
  public.credit_notes,
  public.credit_note_items,
  public.debit_notes,
  public.debit_note_items,
  public.import_feeds,
  public.import_feed_rows,
  public.downloads,
  public.notifications
to authenticated;

-- Read-only tables for authenticated clients (mutated exclusively via Phase 3 transactional RPCs)
grant select on
  public.document_sequences,
  public.audit_logs,
  public.product_batches,
  public.stock_adjustments,
  public.stock_ledger,
  public.receipts,
  public.receipt_allocations,
  public.supplier_payments,
  public.supplier_payment_allocations
to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Enable RLS on all 37 tables
-- ---------------------------------------------------------------------------

alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.organization_settings enable row level security;
alter table public.document_sequences enable row level security;
alter table public.audit_logs enable row level security;
alter table public.warehouses enable row level security;
alter table public.product_groups enable row level security;
alter table public.product_subgroups enable row level security;
alter table public.surgical_guide_products enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.salesman_customer_assignments enable row level security;
alter table public.suppliers enable row level security;
alter table public.product_batches enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.stock_ledger enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.surgical_guide_orders enable row level security;
alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_items enable row level security;
alter table public.purchase_invoices enable row level security;
alter table public.purchase_invoice_items enable row level security;
alter table public.credit_notes enable row level security;
alter table public.credit_note_items enable row level security;
alter table public.debit_notes enable row level security;
alter table public.debit_note_items enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_allocations enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.supplier_payment_allocations enable row level security;
alter table public.import_feeds enable row level security;
alter table public.import_feed_rows enable row level security;
alter table public.downloads enable row level security;
alter table public.notifications enable row level security;

-- ---------------------------------------------------------------------------
-- 4. RLS Policies — Auth, RBAC, Settings & Audit
-- ---------------------------------------------------------------------------

-- roles
create policy roles_select on public.roles
  for select to authenticated
  using ((select private.is_active_user()));

create policy roles_insert on public.roles
  for insert to authenticated
  with check ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')));

create policy roles_update on public.roles
  for update to authenticated
  using ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')))
  with check ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')));

create policy roles_delete on public.roles
  for delete to authenticated
  using ((select private.is_main_admin()) and is_system = false);

-- role_permissions
create policy role_permissions_select on public.role_permissions
  for select to authenticated
  using ((select private.is_active_user()));

create policy role_permissions_write on public.role_permissions
  for insert to authenticated
  with check ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')));

create policy role_permissions_update on public.role_permissions
  for update to authenticated
  using ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')))
  with check ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')));

create policy role_permissions_delete on public.role_permissions
  for delete to authenticated
  using ((select private.is_main_admin()) or (select private.has_permission('userManagement', 'special')));

-- profiles
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.has_permission('userRoles', 'view'))
    or (select private.is_erp_user())
  );

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check ((select private.is_main_admin()));

-- Users may only update their own last_active_at/phone/full_name; role/portal/status/flags require Main Admin
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using ((select private.is_main_admin()) or (select private.has_permission('userRoles', 'special')))
  with check ((select private.is_main_admin()) or (select private.has_permission('userRoles', 'special')));

create policy profiles_delete on public.profiles
  for delete to authenticated
  using ((select private.is_main_admin()));

-- bank_accounts
create policy bank_accounts_select on public.bank_accounts
  for select to authenticated
  using ((select private.is_erp_user()));

create policy bank_accounts_insert on public.bank_accounts
  for insert to authenticated
  with check ((select private.has_permission('settings', 'edit')));

create policy bank_accounts_update on public.bank_accounts
  for update to authenticated
  using ((select private.has_permission('settings', 'edit')))
  with check ((select private.has_permission('settings', 'edit')));

create policy bank_accounts_delete on public.bank_accounts
  for delete to authenticated
  using ((select private.has_permission('settings', 'edit')));

-- organization_settings
create policy org_settings_select on public.organization_settings
  for select to authenticated
  using ((select private.is_active_user()));

create policy org_settings_update on public.organization_settings
  for update to authenticated
  using ((select private.has_permission('settings', 'edit')))
  with check ((select private.has_permission('settings', 'edit')));

-- document_sequences (read-only; mutated via private.next_doc_number)
create policy doc_sequences_select on public.document_sequences
  for select to authenticated
  using ((select private.has_permission('settings', 'view')));

-- audit_logs (read-only append-only)
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using ((select private.has_permission('userManagement', 'view')));

-- ---------------------------------------------------------------------------
-- 5. RLS Policies — Masters
-- ---------------------------------------------------------------------------

-- warehouses
create policy warehouses_select on public.warehouses
  for select to authenticated
  using ((select private.is_active_user()));

create policy warehouses_insert on public.warehouses
  for insert to authenticated
  with check ((select private.has_permission('settings', 'edit')));

create policy warehouses_update on public.warehouses
  for update to authenticated
  using ((select private.has_permission('settings', 'edit')))
  with check ((select private.has_permission('settings', 'edit')));

create policy warehouses_delete on public.warehouses
  for delete to authenticated
  using ((select private.has_permission('settings', 'edit')));

-- product_groups
create policy product_groups_select on public.product_groups
  for select to authenticated
  using ((select private.is_active_user()));

create policy product_groups_insert on public.product_groups
  for insert to authenticated
  with check ((select private.has_permission('productGroups', 'add')) or (select private.has_permission('productGroups', 'import')));

create policy product_groups_update on public.product_groups
  for update to authenticated
  using ((select private.has_permission('productGroups', 'edit')))
  with check ((select private.has_permission('productGroups', 'edit')));

create policy product_groups_delete on public.product_groups
  for delete to authenticated
  using ((select private.has_permission('productGroups', 'delete')));

-- product_subgroups
create policy product_subgroups_select on public.product_subgroups
  for select to authenticated
  using ((select private.is_active_user()));

create policy product_subgroups_insert on public.product_subgroups
  for insert to authenticated
  with check ((select private.has_permission('productSubgroups', 'add')) or (select private.has_permission('productSubgroups', 'import')));

create policy product_subgroups_update on public.product_subgroups
  for update to authenticated
  using ((select private.has_permission('productSubgroups', 'edit')))
  with check ((select private.has_permission('productSubgroups', 'edit')));

create policy product_subgroups_delete on public.product_subgroups
  for delete to authenticated
  using ((select private.has_permission('productSubgroups', 'delete')));

-- surgical_guide_products
create policy sgp_select on public.surgical_guide_products
  for select to authenticated
  using ((select private.is_erp_user()));

create policy sgp_insert on public.surgical_guide_products
  for insert to authenticated
  with check ((select private.has_permission('surgicalGuideProducts', 'add')) or (select private.has_permission('surgicalGuideProducts', 'import')));

create policy sgp_update on public.surgical_guide_products
  for update to authenticated
  using ((select private.has_permission('surgicalGuideProducts', 'edit')))
  with check ((select private.has_permission('surgicalGuideProducts', 'edit')));

create policy sgp_delete on public.surgical_guide_products
  for delete to authenticated
  using ((select private.has_permission('surgicalGuideProducts', 'delete')));

-- products
create policy products_select on public.products
  for select to authenticated
  using (
    (select private.is_erp_user())
    or ((select private.is_active_user()) and status = 'Active')
  );

create policy products_insert on public.products
  for insert to authenticated
  with check ((select private.has_permission('products', 'add')) or (select private.has_permission('products', 'import')));

create policy products_update on public.products
  for update to authenticated
  using ((select private.has_permission('products', 'edit')))
  with check ((select private.has_permission('products', 'edit')));

create policy products_delete on public.products
  for delete to authenticated
  using ((select private.has_permission('products', 'delete')));

-- customers
create policy customers_select on public.customers
  for select to authenticated
  using (
    (select private.has_permission('customers', 'view'))
    or (select private.is_assigned_customer(id))
  );

create policy customers_insert on public.customers
  for insert to authenticated
  with check ((select private.has_permission('customers', 'add')) or (select private.has_permission('customers', 'import')));

create policy customers_update on public.customers
  for update to authenticated
  using ((select private.has_permission('customers', 'edit')))
  with check ((select private.has_permission('customers', 'edit')));

create policy customers_delete on public.customers
  for delete to authenticated
  using ((select private.has_permission('customers', 'delete')));

-- salesman_customer_assignments
create policy sca_select on public.salesman_customer_assignments
  for select to authenticated
  using (
    salesman_user_id = (select auth.uid())
    or (select private.has_permission('userRoles', 'view'))
  );

create policy sca_insert on public.salesman_customer_assignments
  for insert to authenticated
  with check ((select private.is_main_admin()) or (select private.has_permission('userRoles', 'special')));

create policy sca_update on public.salesman_customer_assignments
  for update to authenticated
  using ((select private.is_main_admin()) or (select private.has_permission('userRoles', 'special')))
  with check ((select private.is_main_admin()) or (select private.has_permission('userRoles', 'special')));

create policy sca_delete on public.salesman_customer_assignments
  for delete to authenticated
  using ((select private.is_main_admin()) or (select private.has_permission('userRoles', 'special')));

-- suppliers (ERP only)
create policy suppliers_select on public.suppliers
  for select to authenticated
  using ((select private.has_permission('vendors', 'view')) or (select private.has_permission('purchases', 'view')));

create policy suppliers_insert on public.suppliers
  for insert to authenticated
  with check ((select private.has_permission('vendors', 'add')) or (select private.has_permission('vendors', 'import')));

create policy suppliers_update on public.suppliers
  for update to authenticated
  using ((select private.has_permission('vendors', 'edit')))
  with check ((select private.has_permission('vendors', 'edit')));

create policy suppliers_delete on public.suppliers
  for delete to authenticated
  using ((select private.has_permission('vendors', 'delete')));

-- ---------------------------------------------------------------------------
-- 6. RLS Policies — Inventory (mutations performed via Phase 3 RPCs)
-- ---------------------------------------------------------------------------

create policy product_batches_select on public.product_batches
  for select to authenticated
  using ((select private.has_permission('stockMovement', 'view')) or (select private.has_permission('products', 'view')));

create policy stock_adjustments_select on public.stock_adjustments
  for select to authenticated
  using ((select private.has_permission('stockMovement', 'view')));

create policy stock_ledger_select on public.stock_ledger
  for select to authenticated
  using ((select private.has_permission('stockMovement', 'view')) or (select private.has_permission('reports', 'view')));

-- ---------------------------------------------------------------------------
-- 7. RLS Policies — Operations
-- ---------------------------------------------------------------------------

-- sales_orders
create policy sales_orders_select on public.sales_orders
  for select to authenticated
  using (
    (select private.has_permission('orders', 'view'))
    or (
      salesman_user_id = (select auth.uid())
      and (select private.is_assigned_customer(customer_id))
    )
  );

create policy sales_orders_insert on public.sales_orders
  for insert to authenticated
  with check (
    (select private.has_permission('orders', 'add'))
    or (select private.has_permission('orders', 'import'))
    or (
      status = 'Draft'
      and salesman_user_id = (select auth.uid())
      and (select private.is_assigned_customer(customer_id))
    )
  );

create policy sales_orders_update on public.sales_orders
  for update to authenticated
  using (
    (select private.has_permission('orders', 'edit'))
    or (select private.has_permission('orders', 'approve'))
    or (select private.has_permission('orders', 'special'))
    or (
      status = 'Draft'
      and salesman_user_id = (select auth.uid())
      and (select private.is_assigned_customer(customer_id))
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.can_edit_own_draft_orders = true
      )
    )
  )
  with check (
    (select private.has_permission('orders', 'edit'))
    or (select private.has_permission('orders', 'approve'))
    or (select private.has_permission('orders', 'special'))
    or (
      status = 'Draft'
      and salesman_user_id = (select auth.uid())
      and (select private.is_assigned_customer(customer_id))
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.can_edit_own_draft_orders = true
      )
    )
  );

create policy sales_orders_delete on public.sales_orders
  for delete to authenticated
  using (
    ((select private.has_permission('orders', 'delete')) and status = 'Draft')
    or (
      status = 'Draft'
      and salesman_user_id = (select auth.uid())
      and (select private.is_assigned_customer(customer_id))
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.can_delete_own_draft_orders = true
      )
    )
  );

-- sales_order_items (mirrors parent sales_orders)
create policy sales_order_items_select on public.sales_order_items
  for select to authenticated
  using (exists (select 1 from public.sales_orders o where o.id = order_id));

create policy sales_order_items_insert on public.sales_order_items
  for insert to authenticated
  with check (exists (
    select 1 from public.sales_orders o
    where o.id = order_id
      and (
        (select private.has_permission('orders', 'add'))
        or (select private.has_permission('orders', 'edit'))
        or (select private.has_permission('orders', 'import'))
        or (select private.has_permission('orders', 'special'))
        or (
          o.status = 'Draft'
          and o.salesman_user_id = (select auth.uid())
          and (select private.is_assigned_customer(o.customer_id))
          and exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.can_edit_own_draft_orders = true
          )
        )
      )
  ));

create policy sales_order_items_update on public.sales_order_items
  for update to authenticated
  using (exists (
    select 1 from public.sales_orders o
    where o.id = order_id
      and (
        (select private.has_permission('orders', 'edit'))
        or (select private.has_permission('orders', 'special'))
        or (
          o.status = 'Draft'
          and o.salesman_user_id = (select auth.uid())
          and (select private.is_assigned_customer(o.customer_id))
          and exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.can_edit_own_draft_orders = true
          )
        )
      )
  ))
  with check (exists (
    select 1 from public.sales_orders o
    where o.id = order_id
      and (
        (select private.has_permission('orders', 'edit'))
        or (select private.has_permission('orders', 'special'))
        or (
          o.status = 'Draft'
          and o.salesman_user_id = (select auth.uid())
          and (select private.is_assigned_customer(o.customer_id))
          and exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.can_edit_own_draft_orders = true
          )
        )
      )
  ));

create policy sales_order_items_delete on public.sales_order_items
  for delete to authenticated
  using (exists (
    select 1 from public.sales_orders o
    where o.id = order_id
      and (
        ((select private.has_permission('orders', 'edit')) and o.status <> 'Invoiced')
        or (select private.has_permission('orders', 'special'))
        or (
          o.status = 'Draft'
          and o.salesman_user_id = (select auth.uid())
          and (select private.is_assigned_customer(o.customer_id))
          and exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.can_delete_own_draft_orders = true
          )
        )
      )
  ));

-- surgical_guide_orders (ERP only)
create policy sg_orders_select on public.surgical_guide_orders
  for select to authenticated
  using ((select private.has_permission('surgicalGuides', 'view')));

create policy sg_orders_insert on public.surgical_guide_orders
  for insert to authenticated
  with check ((select private.has_permission('surgicalGuides', 'add')) or (select private.has_permission('surgicalGuides', 'import')));

create policy sg_orders_update on public.surgical_guide_orders
  for update to authenticated
  using (
    (select private.has_permission('surgicalGuides', 'edit'))
    or (select private.has_permission('surgicalGuides', 'approve'))
    or (select private.has_permission('surgicalGuides', 'special'))
  )
  with check (
    (select private.has_permission('surgicalGuides', 'edit'))
    or (select private.has_permission('surgicalGuides', 'approve'))
    or (select private.has_permission('surgicalGuides', 'special'))
  );

create policy sg_orders_delete on public.surgical_guide_orders
  for delete to authenticated
  using ((select private.has_permission('surgicalGuides', 'delete')) and order_status = 'Draft');

-- sales_invoices
create policy sales_invoices_select on public.sales_invoices
  for select to authenticated
  using (
    (select private.has_permission('invoices', 'view'))
    or (select private.is_assigned_customer(customer_id))
  );

create policy sales_invoices_insert on public.sales_invoices
  for insert to authenticated
  with check (
    (select private.has_permission('invoices', 'add'))
    or (select private.has_permission('orders', 'generateInvoice'))
    or (select private.has_permission('surgicalGuides', 'generateInvoice'))
  );

create policy sales_invoices_update on public.sales_invoices
  for update to authenticated
  using (
    (select private.has_permission('invoices', 'edit'))
    or (select private.has_permission('invoices', 'special'))
  )
  with check (
    (select private.has_permission('invoices', 'edit'))
    or (select private.has_permission('invoices', 'special'))
  );

create policy sales_invoices_delete on public.sales_invoices
  for delete to authenticated
  using ((select private.is_main_admin()));

-- sales_invoice_items
create policy sales_invoice_items_select on public.sales_invoice_items
  for select to authenticated
  using (exists (select 1 from public.sales_invoices i where i.id = invoice_id));

create policy sales_invoice_items_insert on public.sales_invoice_items
  for insert to authenticated
  with check ((select private.has_permission('invoices', 'add')) or (select private.has_permission('orders', 'generateInvoice')));

create policy sales_invoice_items_update on public.sales_invoice_items
  for update to authenticated
  using ((select private.has_permission('invoices', 'edit')) or (select private.has_permission('invoices', 'special')))
  with check ((select private.has_permission('invoices', 'edit')) or (select private.has_permission('invoices', 'special')));

create policy sales_invoice_items_delete on public.sales_invoice_items
  for delete to authenticated
  using ((select private.is_main_admin()));

-- purchase_invoices (ERP only)
create policy purchase_invoices_select on public.purchase_invoices
  for select to authenticated
  using ((select private.has_permission('purchases', 'view')) or (select private.has_permission('reports', 'view')));

create policy purchase_invoices_insert on public.purchase_invoices
  for insert to authenticated
  with check ((select private.has_permission('purchases', 'add')) or (select private.has_permission('purchases', 'import')));

create policy purchase_invoices_update on public.purchase_invoices
  for update to authenticated
  using ((select private.has_permission('purchases', 'edit')) or (select private.has_permission('purchases', 'special')))
  with check ((select private.has_permission('purchases', 'edit')) or (select private.has_permission('purchases', 'special')));

create policy purchase_invoices_delete on public.purchase_invoices
  for delete to authenticated
  using ((select private.is_main_admin()));

create policy purchase_invoice_items_select on public.purchase_invoice_items
  for select to authenticated
  using (exists (select 1 from public.purchase_invoices p where p.id = purchase_invoice_id));

create policy purchase_invoice_items_insert on public.purchase_invoice_items
  for insert to authenticated
  with check ((select private.has_permission('purchases', 'add')) or (select private.has_permission('purchases', 'import')));

create policy purchase_invoice_items_update on public.purchase_invoice_items
  for update to authenticated
  using ((select private.has_permission('purchases', 'edit')) or (select private.has_permission('purchases', 'special')))
  with check ((select private.has_permission('purchases', 'edit')) or (select private.has_permission('purchases', 'special')));

create policy purchase_invoice_items_delete on public.purchase_invoice_items
  for delete to authenticated
  using ((select private.is_main_admin()));

-- credit_notes
create policy credit_notes_select on public.credit_notes
  for select to authenticated
  using (
    (select private.has_permission('creditNotes', 'view'))
    or ((select private.is_assigned_customer(customer_id)) and (select private.can_view_outstanding()))
  );

create policy credit_notes_insert on public.credit_notes
  for insert to authenticated
  with check ((select private.has_permission('creditNotes', 'add')) or (select private.has_permission('creditNotes', 'import')));

create policy credit_notes_update on public.credit_notes
  for update to authenticated
  using ((select private.has_permission('creditNotes', 'edit')))
  with check ((select private.has_permission('creditNotes', 'edit')));

create policy credit_notes_delete on public.credit_notes
  for delete to authenticated
  using ((select private.has_permission('creditNotes', 'delete')));

create policy credit_note_items_select on public.credit_note_items
  for select to authenticated
  using (exists (select 1 from public.credit_notes cn where cn.id = credit_note_id));

create policy credit_note_items_insert on public.credit_note_items
  for insert to authenticated
  with check ((select private.has_permission('creditNotes', 'add')) or (select private.has_permission('creditNotes', 'import')));

create policy credit_note_items_update on public.credit_note_items
  for update to authenticated
  using ((select private.has_permission('creditNotes', 'edit')))
  with check ((select private.has_permission('creditNotes', 'edit')));

create policy credit_note_items_delete on public.credit_note_items
  for delete to authenticated
  using ((select private.has_permission('creditNotes', 'delete')));

-- debit_notes (ERP only)
create policy debit_notes_select on public.debit_notes
  for select to authenticated
  using ((select private.has_permission('debitNotes', 'view')) or (select private.has_permission('reports', 'view')));

create policy debit_notes_insert on public.debit_notes
  for insert to authenticated
  with check ((select private.has_permission('debitNotes', 'add')) or (select private.has_permission('debitNotes', 'import')));

create policy debit_notes_update on public.debit_notes
  for update to authenticated
  using ((select private.has_permission('debitNotes', 'edit')))
  with check ((select private.has_permission('debitNotes', 'edit')));

create policy debit_notes_delete on public.debit_notes
  for delete to authenticated
  using ((select private.has_permission('debitNotes', 'delete')));

create policy debit_note_items_select on public.debit_note_items
  for select to authenticated
  using (exists (select 1 from public.debit_notes dn where dn.id = debit_note_id));

create policy debit_note_items_insert on public.debit_note_items
  for insert to authenticated
  with check ((select private.has_permission('debitNotes', 'add')) or (select private.has_permission('debitNotes', 'import')));

create policy debit_note_items_update on public.debit_note_items
  for update to authenticated
  using ((select private.has_permission('debitNotes', 'edit')))
  with check ((select private.has_permission('debitNotes', 'edit')));

create policy debit_note_items_delete on public.debit_note_items
  for delete to authenticated
  using ((select private.has_permission('debitNotes', 'delete')));

-- ---------------------------------------------------------------------------
-- 8. RLS Policies — Receipts & Supplier Payments (read-only via REST; writes via RPC)
-- ---------------------------------------------------------------------------

create policy receipts_select on public.receipts
  for select to authenticated
  using (
    (select private.has_permission('invoices', 'view'))
    or (select private.has_permission('reports', 'view'))
    or (select private.has_permission('tally', 'view'))
    or ((select private.is_assigned_customer(customer_id)) and (select private.can_view_outstanding()))
  );

create policy receipt_allocations_select on public.receipt_allocations
  for select to authenticated
  using (exists (select 1 from public.receipts r where r.id = receipt_id));

create policy supplier_payments_select on public.supplier_payments
  for select to authenticated
  using (
    (select private.has_permission('purchases', 'view'))
    or (select private.has_permission('vendors', 'view'))
    or (select private.has_permission('reports', 'view'))
    or (select private.has_permission('tally', 'view'))
  );

create policy sp_allocations_select on public.supplier_payment_allocations
  for select to authenticated
  using (exists (select 1 from public.supplier_payments sp where sp.id = supplier_payment_id));

-- ---------------------------------------------------------------------------
-- 9. RLS Policies — Import Feeds, Downloads & Notifications
-- ---------------------------------------------------------------------------

create policy import_feeds_select on public.import_feeds
  for select to authenticated
  using ((select private.has_permission('importFeeds', 'view')));

create policy import_feeds_insert on public.import_feeds
  for insert to authenticated
  with check ((select private.has_permission('importFeeds', 'view')));

create policy import_feeds_update on public.import_feeds
  for update to authenticated
  using ((select private.has_permission('importFeeds', 'view')))
  with check ((select private.has_permission('importFeeds', 'view')));

create policy import_feeds_delete on public.import_feeds
  for delete to authenticated
  using ((select private.is_main_admin()));

create policy import_feed_rows_select on public.import_feed_rows
  for select to authenticated
  using (exists (select 1 from public.import_feeds f where f.id = feed_id));

create policy import_feed_rows_insert on public.import_feed_rows
  for insert to authenticated
  with check (exists (select 1 from public.import_feeds f where f.id = feed_id));

create policy downloads_select on public.downloads
  for select to authenticated
  using ((select private.has_permission('downloads', 'view')));

create policy downloads_insert on public.downloads
  for insert to authenticated
  with check ((select private.has_permission('downloads', 'view')));

create policy downloads_delete on public.downloads
  for delete to authenticated
  using ((select private.is_main_admin()));

create policy notifications_select on public.notifications
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (user_id is null and (select private.is_erp_user()))
  );

create policy notifications_update on public.notifications
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or (user_id is null and (select private.is_erp_user()))
  )
  with check (
    user_id = (select auth.uid())
    or (user_id is null and (select private.is_erp_user()))
  );

-- ---------------------------------------------------------------------------
-- 10. Views (security_invoker = true so caller RLS always applies)
-- ---------------------------------------------------------------------------

create or replace view public.v_customer_outstanding
with (security_invoker = true)
as
select
  c.id as customer_id,
  c.opening_balance,
  coalesce(inv.invoiced_total, 0)::numeric(14,2) as invoiced_total,
  coalesce(rcp.paid_total, 0)::numeric(14,2) as paid_total,
  coalesce(cn.credit_note_total, 0)::numeric(14,2) as credit_note_total,
  coalesce(rcp.unallocated_receipts, 0)::numeric(14,2) as unallocated_receipts,
  (c.opening_balance + coalesce(inv.invoiced_total, 0) - coalesce(rcp.paid_total, 0) - coalesce(cn.credit_note_total, 0))::numeric(14,2) as outstanding
from public.customers c
left join (
  select customer_id, sum(grand_total) as invoiced_total
  from public.sales_invoices
  where status <> 'Cancelled'
  group by customer_id
) inv on inv.customer_id = c.id
left join (
  select customer_id, sum(amount_received) as paid_total, sum(unallocated_amount) as unallocated_receipts
  from public.receipts
  group by customer_id
) rcp on rcp.customer_id = c.id
left join (
  select customer_id, sum(total_amount) as credit_note_total
  from public.credit_notes
  where status <> 'Cancelled'
  group by customer_id
) cn on cn.customer_id = c.id;

create or replace view public.v_supplier_outstanding
with (security_invoker = true)
as
select
  s.id as supplier_id,
  s.opening_balance,
  coalesce(pi.billed_total, 0)::numeric(14,2) as billed_total,
  coalesce(sp.paid_total, 0)::numeric(14,2) as paid_total,
  coalesce(dn.debit_note_total, 0)::numeric(14,2) as debit_note_total,
  (s.opening_balance + coalesce(pi.billed_total, 0) - coalesce(sp.paid_total, 0) - coalesce(dn.debit_note_total, 0))::numeric(14,2) as outstanding
from public.suppliers s
left join (
  select supplier_id, sum(grand_total) as billed_total
  from public.purchase_invoices
  where status <> 'Reversed'
  group by supplier_id
) pi on pi.supplier_id = s.id
left join (
  select supplier_id, sum(amount_paid) as paid_total
  from public.supplier_payments
  group by supplier_id
) sp on sp.supplier_id = s.id
left join (
  select vendor_id as supplier_id, sum(total_amount) as debit_note_total
  from public.debit_notes
  where status <> 'Cancelled'
  group by vendor_id
) dn on dn.supplier_id = s.id;

revoke all on public.v_customer_outstanding from anon;
revoke all on public.v_supplier_outstanding from anon;
grant select on public.v_customer_outstanding to authenticated;
grant select on public.v_supplier_outstanding to authenticated;

-- ---------------------------------------------------------------------------
-- 11. Private Storage Buckets (`imports` and `exports`) + storage.objects RLS
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values
  ('imports', 'imports', false),
  ('exports', 'exports', false)
on conflict (id) do nothing;

create policy imports_bucket_select on storage.objects
  for select to authenticated
  using (bucket_id = 'imports' and (select private.has_permission('importFeeds', 'view')));

create policy imports_bucket_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'imports' and (select private.has_permission('importFeeds', 'view')));

create policy imports_bucket_update on storage.objects
  for update to authenticated
  using (bucket_id = 'imports' and (select private.has_permission('importFeeds', 'view')))
  with check (bucket_id = 'imports' and (select private.has_permission('importFeeds', 'view')));

create policy exports_bucket_select on storage.objects
  for select to authenticated
  using (bucket_id = 'exports' and (select private.has_permission('downloads', 'view')));

create policy exports_bucket_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exports' and (select private.has_permission('downloads', 'view')));

create policy exports_bucket_update on storage.objects
  for update to authenticated
  using (bucket_id = 'exports' and (select private.has_permission('downloads', 'view')))
  with check (bucket_id = 'exports' and (select private.has_permission('downloads', 'view')));
