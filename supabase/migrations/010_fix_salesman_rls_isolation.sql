-- Phase 7 Security Fix Migration 010: Enforce strict portal_access='salesman' isolation in RLS
-- Caught by Phase 7 E2E cross-role QA:
--   A Salesman user holding the 'Sales Executive' role (which grants customers.view & reports.view
--   for ERP staff) previously passed unfiltered has_permission(...) SELECT checks on customers,
--   sales_orders, sales_invoices, purchase_invoices, etc.
-- Fix: Gate every ERP-wide permission check behind private.is_erp_user() so portal_access='salesman'
--      accounts can ONLY ever read their assigned customers, own orders, and linked customer docs.

-- customers
drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers
  for select to authenticated
  using (
    ((select private.is_erp_user()) and (select private.has_permission('customers', 'view')))
    or (select private.is_assigned_customer(id))
  );

drop policy if exists customers_insert on public.customers;
create policy customers_insert on public.customers
  for insert to authenticated
  with check ((select private.is_erp_user()) and ((select private.has_permission('customers', 'add')) or (select private.has_permission('customers', 'import'))));

drop policy if exists customers_update on public.customers;
create policy customers_update on public.customers
  for update to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('customers', 'edit')))
  with check ((select private.is_erp_user()) and (select private.has_permission('customers', 'edit')));

drop policy if exists customers_delete on public.customers;
create policy customers_delete on public.customers
  for delete to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('customers', 'delete')));

-- sales_orders
drop policy if exists sales_orders_select on public.sales_orders;
create policy sales_orders_select on public.sales_orders
  for select to authenticated
  using (
    ((select private.is_erp_user()) and (select private.has_permission('orders', 'view')))
    or (
      salesman_user_id = (select auth.uid())
      and (select private.is_assigned_customer(customer_id))
    )
  );

-- sales_invoices
drop policy if exists sales_invoices_select on public.sales_invoices;
create policy sales_invoices_select on public.sales_invoices
  for select to authenticated
  using (
    ((select private.is_erp_user()) and (select private.has_permission('invoices', 'view')))
    or (select private.is_assigned_customer(customer_id))
  );

-- credit_notes
drop policy if exists credit_notes_select on public.credit_notes;
create policy credit_notes_select on public.credit_notes
  for select to authenticated
  using (
    ((select private.is_erp_user()) and (select private.has_permission('creditNotes', 'view')))
    or ((select private.is_assigned_customer(customer_id)) and (select private.can_view_outstanding()))
  );

-- receipts
drop policy if exists receipts_select on public.receipts;
create policy receipts_select on public.receipts
  for select to authenticated
  using (
    (
      (select private.is_erp_user()) and (
        (select private.has_permission('invoices', 'view'))
        or (select private.has_permission('reports', 'view'))
        or (select private.has_permission('tally', 'view'))
      )
    )
    or ((select private.is_assigned_customer(customer_id)) and (select private.can_view_outstanding()))
  );

-- Strictly ERP-only tables (zero Salesman-only access even if role includes reports.view)
drop policy if exists purchase_invoices_select on public.purchase_invoices;
create policy purchase_invoices_select on public.purchase_invoices
  for select to authenticated
  using (
    (select private.is_erp_user()) and (
      (select private.has_permission('purchases', 'view'))
      or (select private.has_permission('reports', 'view'))
    )
  );

drop policy if exists suppliers_select on public.suppliers;
create policy suppliers_select on public.suppliers
  for select to authenticated
  using (
    (select private.is_erp_user()) and (
      (select private.has_permission('vendors', 'view'))
      or (select private.has_permission('purchases', 'view'))
    )
  );

drop policy if exists debit_notes_select on public.debit_notes;
create policy debit_notes_select on public.debit_notes
  for select to authenticated
  using (
    (select private.is_erp_user()) and (
      (select private.has_permission('debitNotes', 'view'))
      or (select private.has_permission('reports', 'view'))
    )
  );

drop policy if exists supplier_payments_select on public.supplier_payments;
create policy supplier_payments_select on public.supplier_payments
  for select to authenticated
  using (
    (select private.is_erp_user()) and (
      (select private.has_permission('purchases', 'view'))
      or (select private.has_permission('vendors', 'view'))
      or (select private.has_permission('reports', 'view'))
      or (select private.has_permission('tally', 'view'))
    )
  );

drop policy if exists stock_ledger_select on public.stock_ledger;
create policy stock_ledger_select on public.stock_ledger
  for select to authenticated
  using (
    (select private.is_erp_user()) and (
      (select private.has_permission('stockMovement', 'view'))
      or (select private.has_permission('reports', 'view'))
    )
  );

drop policy if exists product_batches_select on public.product_batches;
create policy product_batches_select on public.product_batches
  for select to authenticated
  using (
    (select private.is_erp_user()) and (
      (select private.has_permission('stockMovement', 'view'))
      or (select private.has_permission('products', 'view'))
    )
  );

drop policy if exists stock_adjustments_select on public.stock_adjustments;
create policy stock_adjustments_select on public.stock_adjustments
  for select to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('stockMovement', 'view')));

drop policy if exists sg_orders_select on public.surgical_guide_orders;
create policy sg_orders_select on public.surgical_guide_orders
  for select to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('surgicalGuides', 'view')));

drop policy if exists import_feeds_select on public.import_feeds;
create policy import_feeds_select on public.import_feeds
  for select to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('importFeeds', 'view')));

drop policy if exists downloads_select on public.downloads;
create policy downloads_select on public.downloads
  for select to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('downloads', 'view')));

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using ((select private.is_erp_user()) and (select private.has_permission('userManagement', 'view')));
