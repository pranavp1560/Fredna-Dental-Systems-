-- Migration 015: System-Wide Performance Optimization
-- Target project: Fredna Dental Systems (thmdfhzcnzjgqqkvzmxb)
-- Safe & additive: no destructive schema changes, no weakened RLS, all financial math preserved.

-- ---------------------------------------------------------------------------
-- 1. Enable pg_trgm in extensions schema for indexed partial-text (ILIKE) search
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- 2. Trigram GIN indexes for instant ILIKE '%...%' search at 100K+ rows
-- ---------------------------------------------------------------------------
create index if not exists idx_products_name_trgm
  on public.products using gin (name extensions.gin_trgm_ops);
create index if not exists idx_products_sku_trgm
  on public.products using gin (sku extensions.gin_trgm_ops);
create index if not exists idx_products_brand_trgm
  on public.products using gin (brand extensions.gin_trgm_ops);
create index if not exists idx_products_hsn_trgm
  on public.products using gin (hsn_code extensions.gin_trgm_ops);

create index if not exists idx_customers_name_trgm
  on public.customers using gin (name extensions.gin_trgm_ops);
create index if not exists idx_customers_code_trgm
  on public.customers using gin (code extensions.gin_trgm_ops);
create index if not exists idx_customers_phone_trgm
  on public.customers using gin (phone extensions.gin_trgm_ops);
create index if not exists idx_customers_gstin_trgm
  on public.customers using gin (gstin extensions.gin_trgm_ops);
create index if not exists idx_customers_city_trgm
  on public.customers using gin (city extensions.gin_trgm_ops);

create index if not exists idx_suppliers_name_trgm
  on public.suppliers using gin (name extensions.gin_trgm_ops);
create index if not exists idx_suppliers_code_trgm
  on public.suppliers using gin (code extensions.gin_trgm_ops);
create index if not exists idx_suppliers_phone_trgm
  on public.suppliers using gin (phone extensions.gin_trgm_ops);

create index if not exists idx_sales_invoices_number_trgm
  on public.sales_invoices using gin (invoice_number extensions.gin_trgm_ops);
create index if not exists idx_sales_orders_number_trgm
  on public.sales_orders using gin (order_number extensions.gin_trgm_ops);
create index if not exists idx_sg_orders_number_trgm
  on public.surgical_guide_orders using gin (guide_number extensions.gin_trgm_ops);
create index if not exists idx_sg_orders_patient_trgm
  on public.surgical_guide_orders using gin (patient_name extensions.gin_trgm_ops);
create index if not exists idx_sg_orders_doctor_trgm
  on public.surgical_guide_orders using gin (doctor_name extensions.gin_trgm_ops);
create index if not exists idx_purchase_invoices_bill_trgm
  on public.purchase_invoices using gin (bill_number extensions.gin_trgm_ops);
create index if not exists idx_purchase_invoices_supinv_trgm
  on public.purchase_invoices using gin (supplier_invoice_number extensions.gin_trgm_ops);
create index if not exists idx_credit_notes_number_trgm
  on public.credit_notes using gin (credit_note_number extensions.gin_trgm_ops);
create index if not exists idx_debit_notes_number_trgm
  on public.debit_notes using gin (debit_note_number extensions.gin_trgm_ops);
create index if not exists idx_receipts_number_trgm
  on public.receipts using gin (receipt_number extensions.gin_trgm_ops);
create index if not exists idx_receipts_ref_trgm
  on public.receipts using gin (transaction_ref extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 3. Composite & partial B-tree indexes matching ERP query/sort/filter patterns
-- ---------------------------------------------------------------------------
-- Catalog filtering, keyset pagination, and instant low-stock alert lookup
create index if not exists idx_products_status_group_subgroup
  on public.products (status, product_group_id, product_subgroup_id);
create index if not exists idx_products_sku_id
  on public.products (sku, id);
create index if not exists idx_products_low_stock_active
  on public.products (current_stock, min_stock_level)
  where status = 'Active' and current_stock <= min_stock_level;

-- Listing sorts matching db-service.ts ORDER BY clauses
create index if not exists idx_sales_invoices_date_created
  on public.sales_invoices (invoice_date desc, created_at desc);
create index if not exists idx_sales_invoices_customer_active_date
  on public.sales_invoices (customer_id, invoice_date desc)
  where status <> 'Cancelled';
create index if not exists idx_sales_invoices_open_due
  on public.sales_invoices (due_date, customer_id)
  where status in ('Unpaid', 'Partially Paid', 'Overdue');

create index if not exists idx_sales_orders_date_created
  on public.sales_orders (order_date desc, created_at desc);
create index if not exists idx_sales_orders_salesman_date
  on public.sales_orders (salesman_user_id, order_date desc)
  where salesman_user_id is not null;

create index if not exists idx_sg_orders_date_created
  on public.surgical_guide_orders (order_date desc, created_at desc);

create index if not exists idx_purchase_invoices_date_created
  on public.purchase_invoices (bill_date desc, created_at desc);
create index if not exists idx_purchase_invoices_open_due
  on public.purchase_invoices (due_date, supplier_id)
  where status in ('Unpaid', 'Partially Paid');

create index if not exists idx_credit_notes_date_created
  on public.credit_notes (note_date desc, created_at desc);
create index if not exists idx_debit_notes_date_created
  on public.debit_notes (note_date desc, created_at desc);

create index if not exists idx_stock_ledger_product_date_created
  on public.stock_ledger (product_id, txn_date desc, created_at desc);
create index if not exists idx_stock_ledger_date_created
  on public.stock_ledger (txn_date desc, created_at desc);

create index if not exists idx_stock_adjustments_date_created
  on public.stock_adjustments (adjustment_date desc, created_at desc);

create index if not exists idx_import_feed_rows_feed_row
  on public.import_feed_rows (feed_id, row_number asc, id);

-- ---------------------------------------------------------------------------
-- 4. Security-invoker Dashboard Summary RPC (single round-trip aggregation)
--    RLS applies automatically because SECURITY INVOKER is used.
-- ---------------------------------------------------------------------------
create or replace function public.get_dashboard_summary(
  p_from_date date default null,
  p_to_date date default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total_sales', coalesce((
      select sum(si.grand_total)
      from public.sales_invoices si
      where si.status <> 'Cancelled'
        and (p_from_date is null or si.invoice_date >= p_from_date)
        and (p_to_date is null or si.invoice_date <= p_to_date)
    ), 0),
    'invoice_count', coalesce((
      select count(*)
      from public.sales_invoices si
      where si.status <> 'Cancelled'
        and (p_from_date is null or si.invoice_date >= p_from_date)
        and (p_to_date is null or si.invoice_date <= p_to_date)
    ), 0),
    'total_collected', coalesce((
      select sum(r.amount_received)
      from public.receipts r
      where (p_from_date is null or r.receipt_date >= p_from_date)
        and (p_to_date is null or r.receipt_date <= p_to_date)
    ), 0),
    'total_receivable', coalesce((
      select sum(greatest(si.grand_total - si.paid_amount, 0))
      from public.sales_invoices si
      where si.status in ('Unpaid', 'Partially Paid', 'Overdue')
    ), 0),
    'total_purchases', coalesce((
      select sum(pi.grand_total)
      from public.purchase_invoices pi
      where pi.status <> 'Reversed'
        and (p_from_date is null or pi.bill_date >= p_from_date)
        and (p_to_date is null or pi.bill_date <= p_to_date)
    ), 0),
    'open_orders_count', coalesce((
      select count(*)
      from public.sales_orders so
      where so.status in ('Draft', 'Pending Approval', 'Approved', 'Processing')
    ), 0),
    'active_customers_count', coalesce((
      select count(*)
      from public.customers c
      where c.status = 'Active'
    ), 0),
    'active_products_count', coalesce((
      select count(*)
      from public.products p
      where p.status = 'Active'
    ), 0),
    'low_stock_count', coalesce((
      select count(*)
      from public.products p
      where p.status = 'Active'
        and p.current_stock <= p.min_stock_level
    ), 0),
    'inventory_value', coalesce((
      select sum(greatest(p.current_stock, 0) * p.purchase_price)
      from public.products p
      where p.status = 'Active'
    ), 0)
  );
$$;

revoke execute on function public.get_dashboard_summary(date, date) from public, anon;
grant execute on function public.get_dashboard_summary(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Bulk Product Upsert RPC (eliminates N+1 round-trips on product import)
--    Strictly enforces auth.uid() and products.import permission.
-- ---------------------------------------------------------------------------
create or replace function public.bulk_upsert_products_with_stock(
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_idx integer := 0;
  v_ok integer := 0;
  v_failed integer := 0;
  v_errors jsonb := '[]'::jsonb;
  v_sku text;
  v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not (
    (select private.is_main_admin())
    or (select private.has_permission('products', 'import'))
  ) then
    raise exception 'Permission denied: products.import required' using errcode = '42501';
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    raise exception 'p_items must be a JSON array' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_idx := v_idx + 1;
    v_sku := coalesce(v_item->>'sku', '');
    begin
      select public.upsert_product_with_stock(v_item) into v_result;
      v_ok := v_ok + 1;
    exception when others then
      v_failed := v_failed + 1;
      v_errors := v_errors || jsonb_build_object(
        'row', v_idx,
        'sku', v_sku,
        'error', sqlerrm
      );
    end;
  end loop;

  return jsonb_build_object(
    'total', v_idx,
    'succeeded', v_ok,
    'failed', v_failed,
    'errors', v_errors
  );
end;
$$;

revoke execute on function public.bulk_upsert_products_with_stock(jsonb) from public, anon;
grant execute on function public.bulk_upsert_products_with_stock(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Refresh planner statistics on heavily queried tables
-- ---------------------------------------------------------------------------
analyze public.products;
analyze public.customers;
analyze public.suppliers;
analyze public.sales_invoices;
analyze public.sales_orders;
analyze public.surgical_guide_orders;
analyze public.purchase_invoices;
analyze public.credit_notes;
analyze public.debit_notes;
analyze public.receipts;
analyze public.stock_ledger;
