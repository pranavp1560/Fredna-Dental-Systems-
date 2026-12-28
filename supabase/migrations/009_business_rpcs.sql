-- Phase 3 Migration 009: Transactional business RPCs mapped to existing mounted UI mutations
-- Target project: Fredna Dental Systems (thmdfhzcnzjgqqkvzmxb)
-- Security: Every RPC runs SECURITY DEFINER with SET search_path = '', checks auth.uid() & permissions
--           at entry, revokes EXECUTE from PUBLIC/anon, and grants EXECUTE strictly to authenticated.

-- ---------------------------------------------------------------------------
-- 0. Internal helpers (not exposed via PostgREST)
-- ---------------------------------------------------------------------------

create or replace function private.log_audit(
  p_module text,
  p_action text,
  p_entity_table text,
  p_entity_id uuid,
  p_reference_number text,
  p_details text,
  p_old_data jsonb default null,
  p_new_data jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := 'System';
  v_role text := '';
  v_enabled boolean := true;
begin
  select os.audit_trail_enabled into v_enabled from public.organization_settings os where os.id = 1;
  if coalesce(v_enabled, true) = false then
    return;
  end if;

  if v_uid is not null then
    select p.full_name, r.name
      into v_name, v_role
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = v_uid;
  end if;

  insert into public.audit_logs (
    user_id, user_name, user_role_name, module, action,
    entity_table, entity_id, reference_number, details, old_data, new_data
  )
  values (
    v_uid, coalesce(v_name, 'System'), coalesce(v_role, ''),
    p_module, p_action, p_entity_table, p_entity_id,
    coalesce(p_reference_number, ''), coalesce(p_details, ''), p_old_data, p_new_data
  );
end;
$$;

-- Server-side GST calculation matching src/lib/erp-engine.ts
create or replace function private.calc_gst(
  p_taxable numeric,
  p_gst_rate numeric,
  p_company_state_code text,
  p_party_state_code text,
  out cgst numeric,
  out sgst numeric,
  out igst numeric,
  out total_tax numeric
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_inter boolean := (
    coalesce(p_party_state_code, '') <> ''
    and coalesce(p_company_state_code, '') <> ''
    and p_party_state_code <> p_company_state_code
  );
begin
  total_tax := round((coalesce(p_taxable, 0) * coalesce(p_gst_rate, 0)) / 100.0, 2);
  if v_inter then
    cgst := 0;
    sgst := 0;
    igst := total_tax;
  else
    cgst := round(total_tax / 2.0, 2);
    sgst := round(total_tax - cgst, 2);
    igst := 0;
  end if;
end;
$$;

create or replace function private.get_default_warehouse_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.warehouses
  where status = 'Active'
  order by is_default desc, created_at asc
  limit 1;
$$;

create or replace function private.apply_stock_change(
  p_txn_date date,
  p_product_id uuid,
  p_delta numeric,
  p_txn_type text,
  p_source_table text,
  p_source_id uuid,
  p_reference_number text,
  p_unit_cost numeric,
  p_remarks text default null,
  p_batch_id uuid default null,
  p_warehouse_id uuid default null,
  p_allow_negative_override boolean default null
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev numeric(14,3);
  v_next numeric(14,3);
  v_allow_neg boolean;
  v_wh uuid;
begin
  if p_delta = 0 then
    select current_stock into v_prev from public.products where id = p_product_id;
    return coalesce(v_prev, 0);
  end if;

  select current_stock, default_warehouse_id
    into v_prev, v_wh
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Product not found: %', p_product_id;
  end if;

  select os.allow_negative_stock into v_allow_neg from public.organization_settings os where os.id = 1;
  v_allow_neg := coalesce(p_allow_negative_override, v_allow_neg, false);
  v_wh := coalesce(p_warehouse_id, v_wh, private.get_default_warehouse_id());

  v_next := v_prev + p_delta;
  if not v_allow_neg and v_next < 0 then
    raise exception 'Insufficient stock for product % (available: %, requested change: %)', p_product_id, v_prev, p_delta;
  end if;

  update public.products
  set current_stock = v_next
  where id = p_product_id;

  if p_batch_id is not null then
    update public.product_batches
    set qty_available = greatest(0, qty_available + p_delta)
    where id = p_batch_id and product_id = p_product_id;
  end if;

  insert into public.stock_ledger (
    txn_date, product_id, batch_id, warehouse_id, txn_type,
    source_table, source_id, reference_number,
    qty_in, qty_out, previous_stock, updated_stock, unit_cost, remarks, created_by
  )
  values (
    coalesce(p_txn_date, current_date),
    p_product_id,
    p_batch_id,
    v_wh,
    p_txn_type,
    p_source_table,
    p_source_id,
    p_reference_number,
    case when p_delta > 0 then p_delta else 0 end,
    case when p_delta < 0 then abs(p_delta) else 0 end,
    v_prev,
    v_next,
    coalesce(p_unit_cost, 0),
    p_remarks,
    (select auth.uid())
  );

  return v_next;
end;
$$;

revoke execute on function private.log_audit(text, text, text, uuid, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function private.calc_gst(numeric, numeric, text, text) from public, anon, authenticated;
revoke execute on function private.get_default_warehouse_id() from public, anon, authenticated;
revoke execute on function private.apply_stock_change(date, uuid, numeric, text, text, uuid, text, numeric, text, uuid, uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Product upsert with ledger-safe stock update (ProductFormPage)
-- ---------------------------------------------------------------------------

create or replace function public.upsert_product_with_stock(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_is_new boolean := (v_id is null);
  v_target_stock numeric(14,3) := coalesce((p_payload->>'current_stock')::numeric, 0);
  v_prev_stock numeric(14,3) := 0;
  v_delta numeric(14,3);
  v_sku text := trim(coalesce(p_payload->>'sku', ''));
  v_wh uuid := coalesce(nullif(p_payload->>'default_warehouse_id', '')::uuid, private.get_default_warehouse_id());
  v_cost numeric(14,2) := coalesce((p_payload->>'purchase_price')::numeric, 0);
  v_row public.products%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  if v_is_new then
    if not (private.has_permission('products', 'add') or private.has_permission('products', 'import')) then
      raise exception 'Permission denied: products.add';
    end if;

    insert into public.products (
      sku, name, product_group_id, product_subgroup_id, brand, hsn_code,
      gst_rate, uom, purchase_price, selling_price, mrp, min_stock_level,
      current_stock, reserved_stock, batch_tracking_enabled, expiry_tracking_enabled,
      default_warehouse_id, status, description
    )
    values (
      v_sku,
      trim(p_payload->>'name'),
      nullif(p_payload->>'product_group_id', '')::uuid,
      nullif(p_payload->>'product_subgroup_id', '')::uuid,
      coalesce(p_payload->>'brand', ''),
      coalesce(p_payload->>'hsn_code', ''),
      coalesce((p_payload->>'gst_rate')::numeric, 12),
      coalesce(nullif(p_payload->>'uom', ''), 'PCS'),
      v_cost,
      coalesce((p_payload->>'selling_price')::numeric, 0),
      coalesce((p_payload->>'mrp')::numeric, 0),
      coalesce((p_payload->>'min_stock_level')::numeric, 0),
      0,
      0,
      coalesce((p_payload->>'batch_tracking_enabled')::boolean, true),
      coalesce((p_payload->>'expiry_tracking_enabled')::boolean, true),
      v_wh,
      coalesce(nullif(p_payload->>'status', ''), 'Active'),
      nullif(p_payload->>'description', '')
    )
    returning * into v_row;

    if v_target_stock > 0 then
      perform private.apply_stock_change(
        current_date, v_row.id, v_target_stock, 'Opening Stock',
        'products', v_row.id, v_row.sku, v_cost, 'Opening stock balance', null, v_wh, true
      );
    end if;

    perform private.log_audit('Products', 'Create', 'products', v_row.id, v_row.sku, 'Created product ' || v_row.name, null, to_jsonb(v_row));
  else
    if not private.has_permission('products', 'edit') then
      raise exception 'Permission denied: products.edit';
    end if;

    select current_stock into v_prev_stock from public.products where id = v_id for update;
    if not found then
      raise exception 'Product not found';
    end if;

    update public.products
    set
      sku = coalesce(nullif(v_sku, ''), sku),
      name = coalesce(nullif(trim(p_payload->>'name'), ''), name),
      product_group_id = nullif(p_payload->>'product_group_id', '')::uuid,
      product_subgroup_id = nullif(p_payload->>'product_subgroup_id', '')::uuid,
      brand = coalesce(p_payload->>'brand', brand),
      hsn_code = coalesce(p_payload->>'hsn_code', hsn_code),
      gst_rate = coalesce((p_payload->>'gst_rate')::numeric, gst_rate),
      uom = coalesce(nullif(p_payload->>'uom', ''), uom),
      purchase_price = coalesce((p_payload->>'purchase_price')::numeric, purchase_price),
      selling_price = coalesce((p_payload->>'selling_price')::numeric, selling_price),
      mrp = coalesce((p_payload->>'mrp')::numeric, mrp),
      min_stock_level = coalesce((p_payload->>'min_stock_level')::numeric, min_stock_level),
      default_warehouse_id = coalesce(v_wh, default_warehouse_id),
      status = coalesce(nullif(p_payload->>'status', ''), status),
      description = coalesce(p_payload->>'description', description)
    where id = v_id
    returning * into v_row;

    v_delta := v_target_stock - v_prev_stock;
    if v_delta <> 0 then
      perform private.apply_stock_change(
        current_date, v_row.id, v_delta, 'Stock Adjustment',
        'products', v_row.id, v_row.sku, v_row.purchase_price, 'Stock updated from Product Master form', null, v_row.default_warehouse_id, true
      );
    end if;

    perform private.log_audit('Products', 'Update', 'products', v_row.id, v_row.sku, 'Updated product ' || v_row.name, null, to_jsonb(v_row));
  end if;

  select * into v_row from public.products where id = v_row.id;
  return to_jsonb(v_row);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Sales Orders RPCs (OrdersPage, OrderFormPage, SalesmanNewOrderPage, SalesmanOrdersPage)
-- ---------------------------------------------------------------------------

create or replace function public.save_sales_order(
  p_order_id uuid default null,
  p_customer_id uuid default null,
  p_order_date date default current_date,
  p_expected_delivery_date date default null,
  p_items jsonb default '[]'::jsonb,
  p_notes text default null,
  p_adjustment_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
  v_is_erp boolean;
  v_company_state text;
  v_cust public.customers%rowtype;
  v_existing public.sales_orders%rowtype;
  v_order_id uuid;
  v_order_num text;
  v_status text := 'Draft';
  v_item jsonb;
  v_prod public.products%rowtype;
  v_qty numeric(14,3);
  v_rate numeric(14,2);
  v_disc numeric(5,2);
  v_gross numeric(14,2);
  v_taxable numeric(14,2);
  v_cgst numeric(14,2);
  v_sgst numeric(14,2);
  v_igst numeric(14,2);
  v_tax_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_taxable_sum numeric(14,2) := 0;
  v_cgst_sum numeric(14,2) := 0;
  v_sgst_sum numeric(14,2) := 0;
  v_igst_sum numeric(14,2) := 0;
  v_raw_grand numeric(14,2);
  v_grand numeric(14,2);
  v_round_off numeric(14,2);
  v_old_qtys jsonb := '{}'::jsonb;
  v_new_qtys jsonb := '{}'::jsonb;
  v_pid text;
  v_delta numeric(14,3);
  v_invoice_id uuid;
  v_invoice_num text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_profile from public.profiles where id = v_uid and status = 'Active';
  if not found then
    raise exception 'Active profile required';
  end if;

  v_is_erp := (v_profile.portal_access in ('erp', 'both'));

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one line item is required';
  end if;

  select * into v_cust from public.customers where id = p_customer_id;
  if not found then
    raise exception 'Customer not found';
  end if;

  if not v_is_erp and not private.is_assigned_customer(p_customer_id) then
    raise exception 'Customer is not assigned to this salesman';
  end if;

  select state_code into v_company_state from public.organization_settings where id = 1;

  if p_order_id is null then
    if not (v_is_erp and (private.has_permission('orders', 'add') or private.has_permission('orders', 'import')))
       and not (v_profile.portal_access in ('salesman', 'both') and private.is_assigned_customer(p_customer_id)) then
      raise exception 'Permission denied: orders.add';
    end if;

    v_order_num := private.next_doc_number('order', coalesce(p_order_date, current_date));
    insert into public.sales_orders (
      order_number, order_date, expected_delivery_date, customer_id,
      salesman_user_id, status, notes, created_by
    )
    values (
      v_order_num, coalesce(p_order_date, current_date), p_expected_delivery_date, p_customer_id,
      v_uid, 'Draft', p_notes, v_uid
    )
    returning id into v_order_id;
  else
    select * into v_existing from public.sales_orders where id = p_order_id for update;
    if not found then
      raise exception 'Sales order not found';
    end if;

    v_order_id := v_existing.id;
    v_order_num := v_existing.order_number;
    v_status := v_existing.status;

    if v_status = 'Cancelled' then
      raise exception 'Cannot edit a cancelled order';
    end if;

    if v_status = 'Invoiced' then
      if not private.has_permission('orders', 'special') then
        raise exception 'Permission denied: orders.special (Edit Invoiced Order)';
      end if;
      if coalesce(trim(p_adjustment_reason), '') = '' then
        raise exception 'Adjustment reason is required to edit an invoiced order';
      end if;
      -- Snapshot previous item qtys for net-delta stock adjustment
      select coalesce(jsonb_object_agg(product_id::text, sum_qty), '{}'::jsonb)
        into v_old_qtys
      from (
        select product_id, sum(qty) as sum_qty
        from public.sales_order_items
        where order_id = v_order_id
        group by product_id
      ) t;
    else
      if not (
        (v_is_erp and private.has_permission('orders', 'edit'))
        or (v_status = 'Draft' and v_existing.salesman_user_id = v_uid and v_profile.can_edit_own_draft_orders = true)
      ) then
        raise exception 'Permission denied: orders.edit';
      end if;
    end if;

    delete from public.sales_order_items where order_id = v_order_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_prod from public.products where id = (v_item->>'product_id')::uuid;
    if not found then
      raise exception 'Product not found: %', v_item->>'product_id';
    end if;

    v_qty := greatest(0.001, coalesce((v_item->>'qty')::numeric, 0));
    v_rate := greatest(0, coalesce((v_item->>'rate')::numeric, v_prod.selling_price));
    v_disc := least(100, greatest(0, coalesce((v_item->>'discount_percent')::numeric, 0)));

    -- Enforce salesman discount permission server-side
    if not v_is_erp and not v_profile.can_apply_discount then
      v_disc := 0;
    end if;

    v_gross := round(v_qty * v_rate, 2);
    v_taxable := round(v_gross - round((v_gross * v_disc) / 100.0, 2), 2);
    select g.cgst, g.sgst, g.igst, g.total_tax
      into v_cgst, v_sgst, v_igst, v_tax_total
    from private.calc_gst(v_taxable, v_prod.gst_rate, v_company_state, v_cust.state_code) g;

    insert into public.sales_order_items (
      order_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
      hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
      qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
    )
    values (
      v_order_id, v_prod.id, nullif(v_item->>'batch_id', '')::uuid,
      v_prod.sku, v_prod.name, v_prod.hsn_code, v_prod.uom, v_prod.gst_rate,
      nullif(v_item->>'batch_number', ''),
      v_qty, v_rate, v_disc, v_taxable, v_cgst, v_sgst, v_igst, round(v_taxable + v_tax_total, 2)
    );

    v_subtotal := v_subtotal + v_gross;
    v_taxable_sum := v_taxable_sum + v_taxable;
    v_cgst_sum := v_cgst_sum + v_cgst;
    v_sgst_sum := v_sgst_sum + v_sgst;
    v_igst_sum := v_igst_sum + v_igst;

    v_new_qtys := jsonb_set(
      v_new_qtys,
      array[v_prod.id::text],
      to_jsonb(coalesce((v_new_qtys->>v_prod.id::text)::numeric, 0) + v_qty)
    );
  end loop;

  v_raw_grand := v_taxable_sum + v_cgst_sum + v_sgst_sum + v_igst_sum;
  v_grand := round(v_raw_grand, 0);
  v_round_off := round(v_grand - v_raw_grand, 2);

  update public.sales_orders
  set
    customer_id = p_customer_id,
    order_date = coalesce(p_order_date, order_date),
    expected_delivery_date = p_expected_delivery_date,
    subtotal = round(v_subtotal, 2),
    total_discount = round(v_subtotal - v_taxable_sum, 2),
    taxable_amount = round(v_taxable_sum, 2),
    cgst_total = round(v_cgst_sum, 2),
    sgst_total = round(v_sgst_sum, 2),
    igst_total = round(v_igst_sum, 2),
    round_off = v_round_off,
    grand_total = v_grand,
    notes = p_notes,
    last_edited_by = v_uid,
    last_edited_at = now()
  where id = v_order_id;

  -- If editing an already Invoiced order, sync stock delta and linked invoice snapshot
  if v_status = 'Invoiced' then
    for v_pid in
      select distinct key from (
        select jsonb_object_keys(v_old_qtys) as key
        union
        select jsonb_object_keys(v_new_qtys) as key
      ) keys
    loop
      v_delta := coalesce((v_old_qtys->>v_pid)::numeric, 0) - coalesce((v_new_qtys->>v_pid)::numeric, 0);
      if v_delta <> 0 then
        perform private.apply_stock_change(
          current_date, v_pid::uuid, v_delta, 'Stock Adjustment',
          'sales_orders', v_order_id, v_order_num, 0,
          'Invoiced order edit: ' || p_adjustment_reason, null, null, null
        );
      end if;
    end loop;

    select id, invoice_number into v_invoice_id, v_invoice_num
    from public.sales_invoices
    where sales_order_id = v_order_id and status <> 'Cancelled'
    limit 1;

    if v_invoice_id is not null then
      delete from public.sales_invoice_items where invoice_id = v_invoice_id;
      insert into public.sales_invoice_items (
        invoice_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
        hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
        qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
      )
      select
        v_invoice_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
        hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
        qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
      from public.sales_order_items
      where order_id = v_order_id;

      update public.sales_invoices
      set
        customer_id = p_customer_id,
        place_of_supply = v_cust.state,
        place_of_supply_code = v_cust.state_code,
        subtotal = round(v_subtotal, 2),
        total_discount = round(v_subtotal - v_taxable_sum, 2),
        taxable_amount = round(v_taxable_sum, 2),
        cgst_total = round(v_cgst_sum, 2),
        sgst_total = round(v_sgst_sum, 2),
        igst_total = round(v_igst_sum, 2),
        round_off = v_round_off,
        grand_total = v_grand,
        status = case
          when paid_amount >= v_grand - 0.01 then 'Paid'
          when paid_amount > 0 and due_date < current_date then 'Overdue'
          when paid_amount > 0 then 'Partially Paid'
          when due_date < current_date then 'Overdue'
          else 'Unpaid'
        end
      where id = v_invoice_id;
    end if;
  end if;

  perform private.log_audit(
    'Orders',
    case when p_order_id is null then 'Create' else 'Update' end,
    'sales_orders', v_order_id, v_order_num,
    coalesce(p_adjustment_reason, case when p_order_id is null then 'Created sales order' else 'Updated sales order' end),
    null, jsonb_build_object('grand_total', v_grand, 'status', v_status)
  );

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_num, 'status', v_status, 'grand_total', v_grand);
end;
$$;

create or replace function public.approve_sales_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.sales_orders%rowtype;
  v_line record;
begin
  if not private.has_permission('orders', 'approve') then
    raise exception 'Permission denied: orders.approve';
  end if;

  select * into v_order from public.sales_orders where id = p_order_id for update;
  if not found then
    raise exception 'Sales order not found';
  end if;
  if v_order.status <> 'Draft' then
    raise exception 'Only Draft orders can be approved (current: %)', v_order.status;
  end if;

  if not v_order.stock_reserved then
    for v_line in
      select product_id, sum(qty) as total_qty
      from public.sales_order_items
      where order_id = p_order_id
      group by product_id
    loop
      update public.products
      set reserved_stock = reserved_stock + v_line.total_qty
      where id = v_line.product_id;
    end loop;
  end if;

  update public.sales_orders
  set
    status = 'Approved',
    stock_reserved = true,
    approved_by = (select auth.uid()),
    approved_at = now()
  where id = p_order_id;

  perform private.log_audit('Orders', 'Approve', 'sales_orders', v_order.id, v_order.order_number, 'Approved order and reserved stock');
  return jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'status', 'Approved');
end;
$$;

create or replace function public.cancel_sales_order(p_order_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.sales_orders%rowtype;
  v_line record;
begin
  if not (private.has_permission('orders', 'edit') or private.has_permission('orders', 'delete')) then
    raise exception 'Permission denied: cancel order';
  end if;

  select * into v_order from public.sales_orders where id = p_order_id for update;
  if not found then
    raise exception 'Sales order not found';
  end if;
  if v_order.status = 'Invoiced' then
    raise exception 'Cannot cancel an invoiced order; cancel the invoice first';
  end if;
  if v_order.status = 'Cancelled' then
    return jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'status', 'Cancelled');
  end if;

  if v_order.stock_reserved then
    for v_line in
      select product_id, sum(qty) as total_qty
      from public.sales_order_items
      where order_id = p_order_id
      group by product_id
    loop
      update public.products
      set reserved_stock = greatest(0, reserved_stock - v_line.total_qty)
      where id = v_line.product_id;
    end loop;
  end if;

  update public.sales_orders
  set status = 'Cancelled', stock_reserved = false, notes = concat_ws(' | ', nullif(notes, ''), nullif('Cancelled: ' || p_reason, 'Cancelled: '))
  where id = p_order_id;

  perform private.log_audit('Orders', 'Cancel', 'sales_orders', v_order.id, v_order.order_number, coalesce(nullif(p_reason, ''), 'Cancelled sales order'));
  return jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'status', 'Cancelled');
end;
$$;

create or replace function public.delete_draft_sales_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.sales_orders%rowtype;
  v_can_del_own boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_order from public.sales_orders where id = p_order_id for update;
  if not found then
    raise exception 'Sales order not found';
  end if;
  if v_order.status <> 'Draft' then
    raise exception 'Only Draft orders can be deleted';
  end if;

  select can_delete_own_draft_orders into v_can_del_own from public.profiles where id = v_uid and status = 'Active';

  if not (
    private.has_permission('orders', 'delete')
    or (v_order.salesman_user_id = v_uid and coalesce(v_can_del_own, false))
  ) then
    raise exception 'Permission denied: delete draft order';
  end if;

  delete from public.sales_orders where id = p_order_id;
  perform private.log_audit('Orders', 'Delete', 'sales_orders', v_order.id, v_order.order_number, 'Deleted draft sales order');
  return jsonb_build_object('ok', true, 'order_number', v_order.order_number);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sales Invoice conversion & cancellation (InvoicesPage, OrdersPage)
-- ---------------------------------------------------------------------------

create or replace function public.convert_order_to_invoice(
  p_order_id uuid,
  p_invoice_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.sales_orders%rowtype;
  v_cust public.customers%rowtype;
  v_req_approval boolean;
  v_bank_id uuid;
  v_inv_id uuid;
  v_inv_num text;
  v_line record;
  v_batch_id uuid;
  v_batch_num text;
  v_rem numeric(14,3);
  v_take numeric(14,3);
  v_b record;
  v_prod_cost numeric(14,2);
begin
  if not (private.has_permission('orders', 'generateInvoice') or private.has_permission('invoices', 'add')) then
    raise exception 'Permission denied: generate invoice';
  end if;

  select * into v_order from public.sales_orders where id = p_order_id for update;
  if not found then
    raise exception 'Sales order not found';
  end if;

  if v_order.status = 'Invoiced' then
    raise exception 'Order % is already invoiced', v_order.order_number;
  end if;
  if v_order.status = 'Cancelled' then
    raise exception 'Cancelled order cannot be invoiced';
  end if;

  select require_approval_before_invoice, default_bank_account_id
    into v_req_approval, v_bank_id
  from public.organization_settings where id = 1;

  if coalesce(v_req_approval, true) and v_order.status <> 'Approved' then
    raise exception 'Order must be approved before generating an invoice';
  end if;

  select * into v_cust from public.customers where id = v_order.customer_id;
  if v_bank_id is null then
    select id into v_bank_id from public.bank_accounts where is_default = true and status = 'Active' limit 1;
  end if;

  v_inv_num := private.next_doc_number('invoice', coalesce(p_invoice_date, current_date));

  insert into public.sales_invoices (
    invoice_number, invoice_date, due_date, customer_id,
    place_of_supply, place_of_supply_code, payment_terms,
    source_type, sales_order_id, salesman_user_id, bank_account_id,
    order_reference, subtotal, total_discount, taxable_amount,
    cgst_total, sgst_total, igst_total, round_off, grand_total,
    paid_amount, stock_deducted, status, notes, created_by
  )
  values (
    v_inv_num,
    coalesce(p_invoice_date, current_date),
    coalesce(p_invoice_date, current_date) + coalesce(v_cust.credit_days, 30),
    v_cust.id,
    v_cust.state,
    v_cust.state_code,
    'Net ' || coalesce(v_cust.credit_days, 30),
    'Order',
    v_order.id,
    v_order.salesman_user_id,
    v_bank_id,
    v_order.order_number,
    v_order.subtotal,
    v_order.total_discount,
    v_order.taxable_amount,
    v_order.cgst_total,
    v_order.sgst_total,
    v_order.igst_total,
    v_order.round_off,
    v_order.grand_total,
    0,
    true,
    'Unpaid',
    v_order.notes,
    (select auth.uid())
  )
  returning id into v_inv_id;

  -- Deduct stock & FEFO batches per order item
  for v_line in select * from public.sales_order_items where order_id = v_order.id
  loop
    select purchase_price into v_prod_cost from public.products where id = v_line.product_id;
    v_batch_id := v_line.batch_id;
    v_batch_num := v_line.batch_number_snapshot;

    -- FEFO allocate batches if none explicitly set
    if v_batch_id is null then
      v_rem := v_line.qty;
      for v_b in
        select id, batch_number, qty_available
        from public.product_batches
        where product_id = v_line.product_id
          and qty_available > 0
          and (expiry_date is null or expiry_date >= coalesce(p_invoice_date, current_date))
        order by expiry_date asc nulls last
        for update
      loop
        exit when v_rem <= 0;
        v_take := least(v_b.qty_available, v_rem);
        update public.product_batches
        set qty_available = qty_available - v_take
        where id = v_b.id;
        if v_batch_id is null then
          v_batch_id := v_b.id;
          v_batch_num := v_b.batch_number;
        end if;
        v_rem := v_rem - v_take;
      end loop;
    else
      update public.product_batches
      set qty_available = greatest(0, qty_available - v_line.qty)
      where id = v_batch_id and product_id = v_line.product_id;
    end if;

    insert into public.sales_invoice_items (
      invoice_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
      hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
      qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
    )
    values (
      v_inv_id, v_line.product_id, v_batch_id, v_line.sku_snapshot, v_line.product_name_snapshot,
      v_line.hsn_code_snapshot, v_line.uom_snapshot, v_line.gst_rate_snapshot, v_batch_num,
      v_line.qty, v_line.rate, v_line.discount_percent, v_line.taxable_amount,
      v_line.cgst_amount, v_line.sgst_amount, v_line.igst_amount, v_line.total_amount
    );

    -- Note: batch qty already decremented above; pass null batch_id to avoid double-deducting batch
    perform private.apply_stock_change(
      coalesce(p_invoice_date, current_date), v_line.product_id, -v_line.qty,
      'Sales Invoice', 'sales_invoices', v_inv_id, v_inv_num,
      coalesce(v_prod_cost, 0), 'Invoiced from ' || v_order.order_number, null, null, null
    );

    if v_order.stock_reserved then
      update public.products
      set reserved_stock = greatest(0, reserved_stock - v_line.qty)
      where id = v_line.product_id;
    end if;
  end loop;

  update public.sales_orders
  set status = 'Invoiced', stock_reserved = false
  where id = v_order.id;

  perform private.log_audit('Invoices', 'Generate', 'sales_invoices', v_inv_id, v_inv_num, 'Generated from order ' || v_order.order_number);
  return jsonb_build_object('id', v_inv_id, 'invoice_number', v_inv_num, 'grand_total', v_order.grand_total);
end;
$$;

create or replace function public.cancel_sales_invoice(p_invoice_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.sales_invoices%rowtype;
  v_line record;
begin
  if not private.has_permission('invoices', 'special') then
    raise exception 'Permission denied: invoices.special (Cancel Invoice)';
  end if;

  select * into v_inv from public.sales_invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice not found';
  end if;
  if v_inv.status = 'Cancelled' then
    return jsonb_build_object('id', v_inv.id, 'invoice_number', v_inv.invoice_number, 'status', 'Cancelled');
  end if;

  if v_inv.stock_deducted then
    for v_line in select * from public.sales_invoice_items where invoice_id = v_inv.id
    loop
      perform private.apply_stock_change(
        current_date, v_line.product_id, v_line.qty, 'Stock Adjustment',
        'sales_invoices', v_inv.id, v_inv.invoice_number, 0,
        'Invoice cancelled: ' || coalesce(nullif(p_reason, ''), 'No reason provided'),
        v_line.batch_id, null, true
      );
    end loop;
  end if;

  if v_inv.sales_order_id is not null then
    update public.sales_orders set status = 'Approved', stock_reserved = false where id = v_inv.sales_order_id;
  end if;
  if v_inv.surgical_guide_order_id is not null then
    update public.surgical_guide_orders set order_status = 'Approved' where id = v_inv.surgical_guide_order_id;
  end if;

  update public.sales_invoices
  set
    status = 'Cancelled',
    stock_deducted = false,
    cancelled_reason = coalesce(nullif(p_reason, ''), 'Cancelled by admin'),
    cancelled_at = now(),
    cancelled_by = (select auth.uid())
  where id = v_inv.id;

  perform private.log_audit('Invoices', 'Cancel', 'sales_invoices', v_inv.id, v_inv.invoice_number, coalesce(nullif(p_reason, ''), 'Cancelled invoice and reversed stock'));
  return jsonb_build_object('id', v_inv.id, 'invoice_number', v_inv.invoice_number, 'status', 'Cancelled');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Surgical Guide Orders RPCs (SurgicalGuidePage, SurgicalGuideFormPage)
-- ---------------------------------------------------------------------------

create or replace function public.save_surgical_guide(p_payload jsonb, p_adjustment_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_cust public.customers%rowtype;
  v_company_state text;
  v_sgp public.surgical_guide_products%rowtype;
  v_existing public.surgical_guide_orders%rowtype;
  v_guide_num text;
  v_amount numeric(14,2) := greatest(0, coalesce((p_payload->>'amount')::numeric, 0));
  v_courier numeric(14,2) := greatest(0, coalesce((p_payload->>'courier_charges')::numeric, 0));
  v_gst_rate numeric(5,2);
  v_taxable numeric(14,2);
  v_cgst numeric(14,2);
  v_sgst numeric(14,2);
  v_igst numeric(14,2);
  v_tax_total numeric(14,2);
  v_raw numeric(14,2);
  v_grand numeric(14,2);
  v_round numeric(14,2);
  v_status text := coalesce(nullif(p_payload->>'order_status', ''), 'Draft');
  v_row public.surgical_guide_orders%rowtype;
  v_sg_details jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  select * into v_cust from public.customers where id = (p_payload->>'customer_id')::uuid;
  if not found then
    raise exception 'Customer not found';
  end if;

  if nullif(p_payload->>'surgical_guide_product_id', '') is not null then
    select * into v_sgp from public.surgical_guide_products where id = (p_payload->>'surgical_guide_product_id')::uuid;
  end if;

  select state_code into v_company_state from public.organization_settings where id = 1;
  v_gst_rate := coalesce((p_payload->>'gst_rate')::numeric, v_sgp.gst_rate, 12);
  v_taxable := round(v_amount + v_courier, 2);

  select g.cgst, g.sgst, g.igst, g.total_tax
    into v_cgst, v_sgst, v_igst, v_tax_total
  from private.calc_gst(v_taxable, v_gst_rate, v_company_state, v_cust.state_code) g;

  v_raw := v_taxable + v_tax_total;
  v_grand := round(v_raw, 0);
  v_round := round(v_grand - v_raw, 2);

  if v_id is null then
    if not (private.has_permission('surgicalGuides', 'add') or private.has_permission('surgicalGuides', 'import')) then
      raise exception 'Permission denied: surgicalGuides.add';
    end if;
    if v_status = 'Approved' and not private.has_permission('surgicalGuides', 'approve') then
      v_status := 'Draft';
    end if;
    v_guide_num := private.next_doc_number('surgical_guide', coalesce((p_payload->>'order_date')::date, current_date));

    insert into public.surgical_guide_orders (
      guide_number, order_date, expected_date, customer_id, surgical_guide_product_id,
      product_description, hsn_code, patient_name, doctor_name, case_type, arch_type,
      implant_system, teeth_count, scan_reference, amount, courier_charges, gst_rate,
      taxable_amount, cgst_total, sgst_total, igst_total, round_off, grand_total,
      order_status, approved_by, approved_at, notes, created_by
    )
    values (
      v_guide_num,
      coalesce((p_payload->>'order_date')::date, current_date),
      nullif(p_payload->>'expected_date', '')::date,
      v_cust.id,
      v_sgp.id,
      coalesce(nullif(p_payload->>'product_description', ''), v_sgp.name, ''),
      coalesce(nullif(p_payload->>'hsn_code', ''), v_sgp.hsn_code, ''),
      coalesce(p_payload->>'patient_name', ''),
      coalesce(p_payload->>'doctor_name', ''),
      coalesce(nullif(p_payload->>'case_type', ''), 'Single Implant Guide'),
      coalesce(nullif(p_payload->>'arch_type', ''), 'Maxilla (Upper)'),
      coalesce(p_payload->>'implant_system', ''),
      coalesce((p_payload->>'teeth_count')::int, 1),
      coalesce(p_payload->>'scan_reference', ''),
      v_amount, v_courier, v_gst_rate,
      v_taxable, v_cgst, v_sgst, v_igst, v_round, v_grand,
      case when v_status = 'Invoiced' then 'Draft' else v_status end,
      case when v_status = 'Approved' then (select auth.uid()) else null end,
      case when v_status = 'Approved' then now() else null end,
      p_payload->>'notes',
      (select auth.uid())
    )
    returning * into v_row;
  else
    select * into v_existing from public.surgical_guide_orders where id = v_id for update;
    if not found then
      raise exception 'Surgical guide order not found';
    end if;

    if v_existing.order_status = 'Invoiced' then
      if not private.has_permission('surgicalGuides', 'special') then
        raise exception 'Permission denied: surgicalGuides.special (Edit Invoiced Guide)';
      end if;
      if coalesce(trim(p_adjustment_reason), '') = '' then
        raise exception 'Adjustment reason is required to edit an invoiced surgical guide';
      end if;
    elsif not private.has_permission('surgicalGuides', 'edit') then
      raise exception 'Permission denied: surgicalGuides.edit';
    end if;

    update public.surgical_guide_orders
    set
      order_date = coalesce((p_payload->>'order_date')::date, order_date),
      expected_date = nullif(p_payload->>'expected_date', '')::date,
      customer_id = v_cust.id,
      surgical_guide_product_id = coalesce(v_sgp.id, surgical_guide_product_id),
      product_description = coalesce(p_payload->>'product_description', product_description),
      hsn_code = coalesce(p_payload->>'hsn_code', hsn_code),
      patient_name = coalesce(p_payload->>'patient_name', patient_name),
      doctor_name = coalesce(p_payload->>'doctor_name', doctor_name),
      case_type = coalesce(nullif(p_payload->>'case_type', ''), case_type),
      arch_type = coalesce(nullif(p_payload->>'arch_type', ''), arch_type),
      implant_system = coalesce(p_payload->>'implant_system', implant_system),
      teeth_count = coalesce((p_payload->>'teeth_count')::int, teeth_count),
      scan_reference = coalesce(p_payload->>'scan_reference', scan_reference),
      amount = v_amount, courier_charges = v_courier, gst_rate = v_gst_rate,
      taxable_amount = v_taxable, cgst_total = v_cgst, sgst_total = v_sgst,
      igst_total = v_igst, round_off = v_round, grand_total = v_grand,
      notes = coalesce(p_payload->>'notes', notes)
    where id = v_id
    returning * into v_row;

    if v_row.order_status = 'Invoiced' then
      v_sg_details := jsonb_build_object(
        'patientName', v_row.patient_name,
        'doctorName', v_row.doctor_name,
        'caseType', v_row.case_type,
        'archType', v_row.arch_type,
        'implantSystem', v_row.implant_system,
        'teethCount', v_row.teeth_count,
        'scanReference', v_row.scan_reference,
        'productDescription', v_row.product_description,
        'hsnCode', v_row.hsn_code,
        'baseAmount', v_row.amount,
        'courierCharges', v_row.courier_charges
      );
      update public.sales_invoices
      set
        customer_id = v_cust.id,
        place_of_supply = v_cust.state,
        place_of_supply_code = v_cust.state_code,
        surgical_guide_details = v_sg_details,
        subtotal = v_taxable,
        taxable_amount = v_taxable,
        cgst_total = v_cgst,
        sgst_total = v_sgst,
        igst_total = v_igst,
        round_off = v_round,
        grand_total = v_grand
      where surgical_guide_order_id = v_row.id and status <> 'Cancelled';
    end if;
  end if;

  perform private.log_audit(
    'Surgical Guide',
    case when v_id is null then 'Create' else 'Update' end,
    'surgical_guide_orders', v_row.id, v_row.guide_number,
    coalesce(p_adjustment_reason, 'Saved surgical guide order')
  );
  return to_jsonb(v_row);
end;
$$;

create or replace function public.approve_surgical_guide(p_guide_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.surgical_guide_orders%rowtype;
begin
  if not private.has_permission('surgicalGuides', 'approve') then
    raise exception 'Permission denied: surgicalGuides.approve';
  end if;
  select * into v_row from public.surgical_guide_orders where id = p_guide_id for update;
  if not found then
    raise exception 'Surgical guide not found';
  end if;
  if v_row.order_status <> 'Draft' then
    raise exception 'Only Draft surgical guides can be approved';
  end if;

  update public.surgical_guide_orders
  set order_status = 'Approved', approved_by = (select auth.uid()), approved_at = now()
  where id = p_guide_id;

  perform private.log_audit('Surgical Guide', 'Approve', 'surgical_guide_orders', v_row.id, v_row.guide_number, 'Approved surgical guide');
  return jsonb_build_object('id', v_row.id, 'guide_number', v_row.guide_number, 'order_status', 'Approved');
end;
$$;

create or replace function public.convert_surgical_guide_to_invoice(
  p_guide_id uuid,
  p_invoice_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sg public.surgical_guide_orders%rowtype;
  v_cust public.customers%rowtype;
  v_bank_id uuid;
  v_inv_id uuid;
  v_inv_num text;
  v_sg_details jsonb;
begin
  if not (private.has_permission('surgicalGuides', 'generateInvoice') or private.has_permission('invoices', 'add')) then
    raise exception 'Permission denied: generate surgical guide invoice';
  end if;

  select * into v_sg from public.surgical_guide_orders where id = p_guide_id for update;
  if not found then
    raise exception 'Surgical guide not found';
  end if;
  if v_sg.order_status = 'Invoiced' then
    raise exception 'Surgical guide % is already invoiced', v_sg.guide_number;
  end if;

  select * into v_cust from public.customers where id = v_sg.customer_id;
  select default_bank_account_id into v_bank_id from public.organization_settings where id = 1;
  if v_bank_id is null then
    select id into v_bank_id from public.bank_accounts where is_default = true and status = 'Active' limit 1;
  end if;

  v_inv_num := private.next_doc_number('invoice', coalesce(p_invoice_date, current_date));
  v_sg_details := jsonb_build_object(
    'patientName', v_sg.patient_name,
    'doctorName', v_sg.doctor_name,
    'caseType', v_sg.case_type,
    'archType', v_sg.arch_type,
    'implantSystem', v_sg.implant_system,
    'teethCount', v_sg.teeth_count,
    'scanReference', v_sg.scan_reference,
    'productDescription', v_sg.product_description,
    'hsnCode', v_sg.hsn_code,
    'baseAmount', v_sg.amount,
    'courierCharges', v_sg.courier_charges
  );

  insert into public.sales_invoices (
    invoice_number, invoice_date, due_date, customer_id,
    place_of_supply, place_of_supply_code, payment_terms,
    source_type, surgical_guide_order_id, bank_account_id,
    order_reference, surgical_guide_details,
    subtotal, total_discount, taxable_amount, cgst_total, sgst_total, igst_total,
    round_off, grand_total, paid_amount, stock_deducted, status, notes, created_by
  )
  values (
    v_inv_num,
    coalesce(p_invoice_date, current_date),
    coalesce(p_invoice_date, current_date) + coalesce(v_cust.credit_days, 30),
    v_cust.id,
    v_cust.state,
    v_cust.state_code,
    'Net ' || coalesce(v_cust.credit_days, 30),
    'Surgical Guide',
    v_sg.id,
    v_bank_id,
    v_sg.guide_number,
    v_sg_details,
    v_sg.taxable_amount, 0, v_sg.taxable_amount,
    v_sg.cgst_total, v_sg.sgst_total, v_sg.igst_total,
    v_sg.round_off, v_sg.grand_total, 0, false, 'Unpaid', v_sg.notes, (select auth.uid())
  )
  returning id into v_inv_id;

  update public.surgical_guide_orders set order_status = 'Invoiced' where id = v_sg.id;
  perform private.log_audit('Invoices', 'Generate', 'sales_invoices', v_inv_id, v_inv_num, 'Generated from surgical guide ' || v_sg.guide_number);
  return jsonb_build_object('id', v_inv_id, 'invoice_number', v_inv_num, 'grand_total', v_sg.grand_total);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Purchase Invoices RPCs (PurchasesPage, PurchaseFormPage)
-- ---------------------------------------------------------------------------

create or replace function public.save_purchase_invoice(
  p_purchase_id uuid default null,
  p_supplier_id uuid default null,
  p_supplier_invoice_number text default '',
  p_bill_date date default current_date,
  p_due_date date default null,
  p_items jsonb default '[]'::jsonb,
  p_notes text default null,
  p_skip_stock_update boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sup public.suppliers%rowtype;
  v_company_state text;
  v_existing public.purchase_invoices%rowtype;
  v_id uuid;
  v_bill_num text;
  v_item jsonb;
  v_prod public.products%rowtype;
  v_qty numeric(14,3);
  v_rate numeric(14,2);
  v_disc numeric(5,2);
  v_gross numeric(14,2);
  v_taxable numeric(14,2);
  v_cgst numeric(14,2);
  v_sgst numeric(14,2);
  v_igst numeric(14,2);
  v_tax_total numeric(14,2);
  v_taxable_sum numeric(14,2) := 0;
  v_cgst_sum numeric(14,2) := 0;
  v_sgst_sum numeric(14,2) := 0;
  v_igst_sum numeric(14,2) := 0;
  v_grand numeric(14,2);
  v_old_qtys jsonb := '{}'::jsonb;
  v_new_qtys jsonb := '{}'::jsonb;
  v_pid text;
  v_delta numeric(14,3);
  v_wh uuid := private.get_default_warehouse_id();
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  select * into v_sup from public.suppliers where id = p_supplier_id;
  if not found then
    raise exception 'Supplier not found';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase line item is required';
  end if;

  select state_code into v_company_state from public.organization_settings where id = 1;

  if p_purchase_id is null then
    if not (private.has_permission('purchases', 'add') or private.has_permission('purchases', 'import')) then
      raise exception 'Permission denied: purchases.add';
    end if;
    v_bill_num := private.next_doc_number('purchase', coalesce(p_bill_date, current_date));
    insert into public.purchase_invoices (
      bill_number, supplier_invoice_number, bill_date, due_date,
      supplier_id, warehouse_id, stock_posted, status, notes, created_by
    )
    values (
      v_bill_num, trim(p_supplier_invoice_number), coalesce(p_bill_date, current_date),
      coalesce(p_due_date, coalesce(p_bill_date, current_date) + 30),
      v_sup.id, v_wh, not p_skip_stock_update, 'Unpaid', p_notes, (select auth.uid())
    )
    returning id into v_id;
  else
    if not private.has_permission('purchases', 'edit') then
      raise exception 'Permission denied: purchases.edit';
    end if;
    select * into v_existing from public.purchase_invoices where id = p_purchase_id for update;
    if not found then
      raise exception 'Purchase invoice not found';
    end if;
    if v_existing.status = 'Reversed' then
      raise exception 'Cannot edit a reversed purchase invoice';
    end if;
    v_id := v_existing.id;
    v_bill_num := v_existing.bill_number;
    v_wh := coalesce(v_existing.warehouse_id, v_wh);

    select coalesce(jsonb_object_agg(product_id::text, sum_qty), '{}'::jsonb)
      into v_old_qtys
    from (
      select product_id, sum(qty) as sum_qty
      from public.purchase_invoice_items
      where purchase_invoice_id = v_id
      group by product_id
    ) t;

    delete from public.purchase_invoice_items where purchase_invoice_id = v_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_prod from public.products where id = (v_item->>'product_id')::uuid;
    if not found then
      raise exception 'Product not found: %', v_item->>'product_id';
    end if;

    v_qty := greatest(0.001, coalesce((v_item->>'qty')::numeric, 0));
    v_rate := greatest(0, coalesce((v_item->>'rate')::numeric, v_prod.purchase_price));
    v_disc := least(100, greatest(0, coalesce((v_item->>'discount_percent')::numeric, 0)));
    v_gross := round(v_qty * v_rate, 2);
    v_taxable := round(v_gross - round((v_gross * v_disc) / 100.0, 2), 2);
    select g.cgst, g.sgst, g.igst, g.total_tax
      into v_cgst, v_sgst, v_igst, v_tax_total
    from private.calc_gst(v_taxable, v_prod.gst_rate, v_company_state, v_sup.state_code) g;

    insert into public.purchase_invoice_items (
      purchase_invoice_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
      hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
      qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
    )
    values (
      v_id, v_prod.id, nullif(v_item->>'batch_id', '')::uuid,
      v_prod.sku, v_prod.name, v_prod.hsn_code, v_prod.uom, v_prod.gst_rate,
      nullif(v_item->>'batch_number', ''),
      v_qty, v_rate, v_disc, v_taxable, v_cgst, v_sgst, v_igst, round(v_taxable + v_tax_total, 2)
    );

    v_taxable_sum := v_taxable_sum + v_taxable;
    v_cgst_sum := v_cgst_sum + v_cgst;
    v_sgst_sum := v_sgst_sum + v_sgst;
    v_igst_sum := v_igst_sum + v_igst;

    v_new_qtys := jsonb_set(
      v_new_qtys,
      array[v_prod.id::text],
      to_jsonb(coalesce((v_new_qtys->>v_prod.id::text)::numeric, 0) + v_qty)
    );
  end loop;

  v_grand := round(v_taxable_sum + v_cgst_sum + v_sgst_sum + v_igst_sum, 0);

  update public.purchase_invoices
  set
    supplier_id = v_sup.id,
    supplier_invoice_number = trim(p_supplier_invoice_number),
    bill_date = coalesce(p_bill_date, bill_date),
    due_date = coalesce(p_due_date, due_date),
    taxable_amount = round(v_taxable_sum, 2),
    cgst_total = round(v_cgst_sum, 2),
    sgst_total = round(v_sgst_sum, 2),
    igst_total = round(v_igst_sum, 2),
    grand_total = v_grand,
    notes = coalesce(p_notes, notes),
    status = case
      when paid_amount >= v_grand - 0.01 then 'Paid'
      when paid_amount > 0 and coalesce(p_due_date, due_date) < current_date then 'Overdue'
      when paid_amount > 0 then 'Partially Paid'
      when coalesce(p_due_date, due_date) < current_date then 'Overdue'
      else 'Unpaid'
    end
  where id = v_id;

  if not p_skip_stock_update then
    for v_pid in
      select distinct key from (
        select jsonb_object_keys(v_old_qtys) as key
        union
        select jsonb_object_keys(v_new_qtys) as key
      ) keys
    loop
      v_delta := coalesce((v_new_qtys->>v_pid)::numeric, 0) - coalesce((v_old_qtys->>v_pid)::numeric, 0);
      if v_delta <> 0 then
        perform private.apply_stock_change(
          coalesce(p_bill_date, current_date), v_pid::uuid, v_delta,
          case when p_purchase_id is null then 'Purchase' else 'Purchase Edit' end,
          'purchase_invoices', v_id, v_bill_num, 0,
          'Vendor bill ' || trim(p_supplier_invoice_number), null, v_wh, true
        );
      end if;
    end loop;
  end if;

  perform private.log_audit(
    'Purchases', case when p_purchase_id is null then 'Create' else 'Update' end,
    'purchase_invoices', v_id, v_bill_num,
    'Purchase bill ' || trim(p_supplier_invoice_number)
  );
  return jsonb_build_object('id', v_id, 'bill_number', v_bill_num, 'grand_total', v_grand);
end;
$$;

create or replace function public.reverse_purchase_invoice(p_purchase_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pi public.purchase_invoices%rowtype;
  v_line record;
begin
  if not private.has_permission('purchases', 'special') then
    raise exception 'Permission denied: purchases.special (Reverse Purchase)';
  end if;
  select * into v_pi from public.purchase_invoices where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase invoice not found';
  end if;
  if v_pi.status = 'Reversed' then
    return jsonb_build_object('id', v_pi.id, 'bill_number', v_pi.bill_number, 'status', 'Reversed');
  end if;

  if v_pi.stock_posted then
    for v_line in select * from public.purchase_invoice_items where purchase_invoice_id = v_pi.id
    loop
      perform private.apply_stock_change(
        current_date, v_line.product_id, -v_line.qty, 'Purchase Reversal',
        'purchase_invoices', v_pi.id, v_pi.bill_number, v_line.rate,
        coalesce(nullif(p_reason, ''), 'Purchase reversed'), v_line.batch_id, v_pi.warehouse_id, true
      );
    end loop;
  end if;

  update public.purchase_invoices
  set
    status = 'Reversed',
    stock_posted = false,
    reversed_reason = coalesce(nullif(p_reason, ''), 'Reversed'),
    reversed_at = now(),
    reversed_by = (select auth.uid())
  where id = v_pi.id;

  perform private.log_audit('Purchases', 'Reverse', 'purchase_invoices', v_pi.id, v_pi.bill_number, coalesce(nullif(p_reason, ''), 'Reversed purchase'));
  return jsonb_build_object('id', v_pi.id, 'bill_number', v_pi.bill_number, 'status', 'Reversed');
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Credit Notes & Debit Notes RPCs
-- ---------------------------------------------------------------------------

create or replace function public.create_credit_note(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cust public.customers%rowtype;
  v_company_state text;
  v_note_kind text := p_payload->>'note_kind';
  v_affects_inv boolean := coalesce((p_payload->>'affects_inventory')::boolean, v_note_kind = 'Goods Return');
  v_cn_date date := coalesce((p_payload->>'note_date')::date, current_date);
  v_cn_num text;
  v_cn_id uuid;
  v_items jsonb := coalesce(p_payload->'items', '[]'::jsonb);
  v_item jsonb;
  v_prod public.products%rowtype;
  v_qty numeric(14,3);
  v_rate numeric(14,2);
  v_disc numeric(5,2);
  v_taxable numeric(14,2);
  v_cgst numeric(14,2);
  v_sgst numeric(14,2);
  v_igst numeric(14,2);
  v_tax_total numeric(14,2);
  v_taxable_sum numeric(14,2) := 0;
  v_cgst_sum numeric(14,2) := 0;
  v_sgst_sum numeric(14,2) := 0;
  v_igst_sum numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
begin
  if not (private.has_permission('creditNotes', 'add') or private.has_permission('creditNotes', 'import')) then
    raise exception 'Permission denied: creditNotes.add';
  end if;

  select * into v_cust from public.customers where id = (p_payload->>'customer_id')::uuid;
  if not found then raise exception 'Customer not found'; end if;
  select state_code into v_company_state from public.organization_settings where id = 1;

  v_cn_num := private.next_doc_number('credit_note', v_cn_date);

  insert into public.credit_notes (
    credit_note_number, note_date, customer_id, sales_invoice_id,
    note_kind, affects_inventory, reason, status, created_by
  )
  values (
    v_cn_num, v_cn_date, v_cust.id, nullif(p_payload->>'sales_invoice_id', '')::uuid,
    v_note_kind, v_affects_inv, coalesce(p_payload->>'reason', ''), 'Adjusted', (select auth.uid())
  )
  returning id into v_cn_id;

  if v_note_kind = 'Goods Return' and jsonb_array_length(v_items) > 0 then
    for v_item in select * from jsonb_array_elements(v_items)
    loop
      select * into v_prod from public.products where id = (v_item->>'product_id')::uuid;
      if not found then raise exception 'Product not found'; end if;
      v_qty := greatest(0.001, coalesce((v_item->>'qty')::numeric, 0));
      v_rate := greatest(0, coalesce((v_item->>'rate')::numeric, v_prod.selling_price));
      v_disc := least(100, greatest(0, coalesce((v_item->>'discount_percent')::numeric, 0)));
      v_taxable := round(v_qty * v_rate - round(v_qty * v_rate * v_disc / 100.0, 2), 2);
      select g.cgst, g.sgst, g.igst, g.total_tax into v_cgst, v_sgst, v_igst, v_tax_total
      from private.calc_gst(v_taxable, v_prod.gst_rate, v_company_state, v_cust.state_code) g;

      insert into public.credit_note_items (
        credit_note_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
        hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
        qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
      )
      values (
        v_cn_id, v_prod.id, nullif(v_item->>'batch_id', '')::uuid,
        v_prod.sku, v_prod.name, v_prod.hsn_code, v_prod.uom, v_prod.gst_rate,
        nullif(v_item->>'batch_number', ''),
        v_qty, v_rate, v_disc, v_taxable, v_cgst, v_sgst, v_igst, round(v_taxable + v_tax_total, 2)
      );

      v_taxable_sum := v_taxable_sum + v_taxable;
      v_cgst_sum := v_cgst_sum + v_cgst;
      v_sgst_sum := v_sgst_sum + v_sgst;
      v_igst_sum := v_igst_sum + v_igst;

      if v_affects_inv then
        perform private.apply_stock_change(
          v_cn_date, v_prod.id, v_qty, 'Credit Note Return',
          'credit_notes', v_cn_id, v_cn_num, v_prod.purchase_price,
          coalesce(p_payload->>'reason', 'Credit note return'), nullif(v_item->>'batch_id', '')::uuid, null, true
        );
      end if;
    end loop;
  else
    v_taxable_sum := round(coalesce((p_payload->>'taxable_amount')::numeric, 0), 2);
    select g.cgst, g.sgst, g.igst into v_cgst_sum, v_sgst_sum, v_igst_sum
    from private.calc_gst(v_taxable_sum, coalesce((p_payload->>'gst_rate')::numeric, 0), v_company_state, v_cust.state_code) g;
  end if;

  v_total := round(v_taxable_sum + v_cgst_sum + v_sgst_sum + v_igst_sum, 2);

  update public.credit_notes
  set
    taxable_amount = round(v_taxable_sum, 2),
    cgst_total = round(v_cgst_sum, 2),
    sgst_total = round(v_sgst_sum, 2),
    igst_total = round(v_igst_sum, 2),
    total_amount = v_total,
    adjusted_amount = v_total
  where id = v_cn_id;

  perform private.log_audit('Credit Notes', 'Create', 'credit_notes', v_cn_id, v_cn_num, coalesce(p_payload->>'reason', 'Created credit note'));
  return jsonb_build_object('id', v_cn_id, 'credit_note_number', v_cn_num, 'total_amount', v_total);
end;
$$;

create or replace function public.create_debit_note(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sup public.suppliers%rowtype;
  v_company_state text;
  v_note_kind text := p_payload->>'note_kind';
  v_affects_inv boolean := coalesce((p_payload->>'affects_inventory')::boolean, v_note_kind = 'Goods Return');
  v_dn_date date := coalesce((p_payload->>'note_date')::date, current_date);
  v_dn_num text;
  v_dn_id uuid;
  v_items jsonb := coalesce(p_payload->'items', '[]'::jsonb);
  v_item jsonb;
  v_prod public.products%rowtype;
  v_qty numeric(14,3);
  v_rate numeric(14,2);
  v_disc numeric(5,2);
  v_taxable numeric(14,2);
  v_cgst numeric(14,2);
  v_sgst numeric(14,2);
  v_igst numeric(14,2);
  v_tax_total numeric(14,2);
  v_taxable_sum numeric(14,2) := 0;
  v_cgst_sum numeric(14,2) := 0;
  v_sgst_sum numeric(14,2) := 0;
  v_igst_sum numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
begin
  if not (private.has_permission('debitNotes', 'add') or private.has_permission('debitNotes', 'import')) then
    raise exception 'Permission denied: debitNotes.add';
  end if;

  select * into v_sup from public.suppliers where id = (p_payload->>'vendor_id')::uuid;
  if not found then raise exception 'Vendor not found'; end if;
  select state_code into v_company_state from public.organization_settings where id = 1;

  v_dn_num := private.next_doc_number('debit_note', v_dn_date);

  insert into public.debit_notes (
    debit_note_number, note_date, vendor_id, purchase_invoice_id,
    note_kind, affects_inventory, reason, status, created_by
  )
  values (
    v_dn_num, v_dn_date, v_sup.id, nullif(p_payload->>'purchase_invoice_id', '')::uuid,
    v_note_kind, v_affects_inv, coalesce(p_payload->>'reason', ''), 'Adjusted', (select auth.uid())
  )
  returning id into v_dn_id;

  if v_note_kind = 'Goods Return' and jsonb_array_length(v_items) > 0 then
    for v_item in select * from jsonb_array_elements(v_items)
    loop
      select * into v_prod from public.products where id = (v_item->>'product_id')::uuid;
      if not found then raise exception 'Product not found'; end if;
      v_qty := greatest(0.001, coalesce((v_item->>'qty')::numeric, 0));
      v_rate := greatest(0, coalesce((v_item->>'rate')::numeric, v_prod.purchase_price));
      v_disc := least(100, greatest(0, coalesce((v_item->>'discount_percent')::numeric, 0)));
      v_taxable := round(v_qty * v_rate - round(v_qty * v_rate * v_disc / 100.0, 2), 2);
      select g.cgst, g.sgst, g.igst, g.total_tax into v_cgst, v_sgst, v_igst, v_tax_total
      from private.calc_gst(v_taxable, v_prod.gst_rate, v_company_state, v_sup.state_code) g;

      insert into public.debit_note_items (
        debit_note_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
        hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
        qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
      )
      values (
        v_dn_id, v_prod.id, nullif(v_item->>'batch_id', '')::uuid,
        v_prod.sku, v_prod.name, v_prod.hsn_code, v_prod.uom, v_prod.gst_rate,
        nullif(v_item->>'batch_number', ''),
        v_qty, v_rate, v_disc, v_taxable, v_cgst, v_sgst, v_igst, round(v_taxable + v_tax_total, 2)
      );

      v_taxable_sum := v_taxable_sum + v_taxable;
      v_cgst_sum := v_cgst_sum + v_cgst;
      v_sgst_sum := v_sgst_sum + v_sgst;
      v_igst_sum := v_igst_sum + v_igst;

      if v_affects_inv then
        perform private.apply_stock_change(
          v_dn_date, v_prod.id, -v_qty, 'Debit Note Return',
          'debit_notes', v_dn_id, v_dn_num, v_prod.purchase_price,
          coalesce(p_payload->>'reason', 'Debit note return'), nullif(v_item->>'batch_id', '')::uuid, null, null
        );
      end if;
    end loop;
  else
    v_taxable_sum := round(coalesce((p_payload->>'taxable_amount')::numeric, 0), 2);
    select g.cgst, g.sgst, g.igst into v_cgst_sum, v_sgst_sum, v_igst_sum
    from private.calc_gst(v_taxable_sum, coalesce((p_payload->>'gst_rate')::numeric, 0), v_company_state, v_sup.state_code) g;
  end if;

  v_total := round(v_taxable_sum + v_cgst_sum + v_sgst_sum + v_igst_sum, 2);

  update public.debit_notes
  set
    taxable_amount = round(v_taxable_sum, 2),
    cgst_total = round(v_cgst_sum, 2),
    sgst_total = round(v_sgst_sum, 2),
    igst_total = round(v_igst_sum, 2),
    total_amount = v_total
  where id = v_dn_id;

  perform private.log_audit('Debit Notes', 'Create', 'debit_notes', v_dn_id, v_dn_num, coalesce(p_payload->>'reason', 'Created debit note'));
  return jsonb_build_object('id', v_dn_id, 'debit_note_number', v_dn_num, 'total_amount', v_total);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Manual Stock Adjustment RPC (StockMovementPage)
-- ---------------------------------------------------------------------------

create or replace function public.create_stock_adjustment(
  p_product_id uuid,
  p_adjustment_type text,
  p_quantity numeric,
  p_reason text,
  p_adjustment_date date default current_date,
  p_batch_id uuid default null,
  p_warehouse_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wh uuid;
  v_adj_num text;
  v_adj_id uuid;
  v_delta numeric(14,3);
  v_txn_type text;
  v_updated numeric(14,3);
  v_cost numeric(14,2);
begin
  if not private.has_permission('stockMovement', 'special') then
    raise exception 'Permission denied: stockMovement.special (Manual Stock Adjust)';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Adjustment quantity must be greater than zero';
  end if;
  if p_adjustment_type not in ('Increase', 'Decrease', 'Damage / Expiry Write-Off') then
    raise exception 'Invalid adjustment type';
  end if;

  select purchase_price, default_warehouse_id into v_cost, v_wh from public.products where id = p_product_id;
  if not found then raise exception 'Product not found'; end if;
  v_wh := coalesce(p_warehouse_id, v_wh, private.get_default_warehouse_id());

  v_adj_num := private.next_doc_number('stock_adjustment', coalesce(p_adjustment_date, current_date));
  insert into public.stock_adjustments (
    adjustment_number, adjustment_date, product_id, batch_id, warehouse_id,
    adjustment_type, quantity, reason, created_by
  )
  values (
    v_adj_num, coalesce(p_adjustment_date, current_date), p_product_id, p_batch_id, v_wh,
    p_adjustment_type, p_quantity, coalesce(trim(p_reason), 'Manual adjustment'), (select auth.uid())
  )
  returning id into v_adj_id;

  v_delta := case when p_adjustment_type = 'Increase' then p_quantity else -p_quantity end;
  v_txn_type := case when p_adjustment_type = 'Damage / Expiry Write-Off' then 'Damage / Expiry Write-Off' else 'Stock Adjustment' end;

  v_updated := private.apply_stock_change(
    coalesce(p_adjustment_date, current_date), p_product_id, v_delta, v_txn_type,
    'stock_adjustments', v_adj_id, v_adj_num, coalesce(v_cost, 0), p_reason, p_batch_id, v_wh, null
  );

  perform private.log_audit('Stock Movement', 'Adjust', 'stock_adjustments', v_adj_id, v_adj_num, p_adjustment_type || ' ' || p_quantity || ': ' || coalesce(p_reason, ''));
  return jsonb_build_object('id', v_adj_id, 'adjustment_number', v_adj_num, 'updated_stock', v_updated);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Receipts & Supplier Payments RPCs (supporting active ledgers & Tally)
-- ---------------------------------------------------------------------------

create or replace function public.record_customer_receipt(
  p_customer_id uuid,
  p_receipt_date date,
  p_payment_mode text,
  p_amount_received numeric,
  p_bank_account_id uuid default null,
  p_account_name text default '',
  p_transaction_ref text default '',
  p_allocations jsonb default '[]'::jsonb,
  p_remarks text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rcp_id uuid;
  v_rcp_num text;
  v_alloc jsonb;
  v_inv_id uuid;
  v_alloc_amt numeric(14,2);
  v_alloc_sum numeric(14,2) := 0;
  v_unalloc numeric(14,2);
begin
  if not (private.has_permission('invoices', 'special') or private.has_permission('invoices', 'edit') or private.is_main_admin()) then
    raise exception 'Permission denied: record customer receipt';
  end if;
  if p_amount_received is null or p_amount_received <= 0 then
    raise exception 'Amount received must be greater than zero';
  end if;

  v_rcp_num := private.next_doc_number('receipt', coalesce(p_receipt_date, current_date));

  insert into public.receipts (
    receipt_number, receipt_date, customer_id, bank_account_id,
    payment_mode, account_name, amount_received, unallocated_amount,
    transaction_ref, remarks, created_by
  )
  values (
    v_rcp_num, coalesce(p_receipt_date, current_date), p_customer_id, p_bank_account_id,
    p_payment_mode, coalesce(p_account_name, ''), p_amount_received, p_amount_received,
    coalesce(p_transaction_ref, ''), p_remarks, (select auth.uid())
  )
  returning id into v_rcp_id;

  for v_alloc in select * from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
  loop
    v_inv_id := (v_alloc->>'invoice_id')::uuid;
    v_alloc_amt := coalesce((v_alloc->>'allocated_amount')::numeric, 0);
    continue when v_alloc_amt <= 0;

    insert into public.receipt_allocations (receipt_id, sales_invoice_id, allocated_amount)
    values (v_rcp_id, v_inv_id, v_alloc_amt);

    update public.sales_invoices
    set
      paid_amount = least(grand_total, paid_amount + v_alloc_amt),
      status = case
        when least(grand_total, paid_amount + v_alloc_amt) >= grand_total - 0.01 then 'Paid'
        when due_date < current_date then 'Overdue'
        else 'Partially Paid'
      end
    where id = v_inv_id and customer_id = p_customer_id and status <> 'Cancelled';

    v_alloc_sum := v_alloc_sum + v_alloc_amt;
  end loop;

  v_unalloc := greatest(0, round(p_amount_received - v_alloc_sum, 2));
  update public.receipts set unallocated_amount = v_unalloc where id = v_rcp_id;

  perform private.log_audit('Receipts', 'Create', 'receipts', v_rcp_id, v_rcp_num, 'Received ' || p_amount_received || ' via ' || p_payment_mode);
  return jsonb_build_object('id', v_rcp_id, 'receipt_number', v_rcp_num, 'unallocated_amount', v_unalloc);
end;
$$;

create or replace function public.record_supplier_payment(
  p_supplier_id uuid,
  p_payment_date date,
  p_payment_mode text,
  p_amount_paid numeric,
  p_bank_account_id uuid default null,
  p_account_name text default '',
  p_transaction_ref text default '',
  p_allocations jsonb default '[]'::jsonb,
  p_remarks text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay_id uuid;
  v_pay_num text;
  v_alloc jsonb;
  v_bill_id uuid;
  v_alloc_amt numeric(14,2);
  v_alloc_sum numeric(14,2) := 0;
  v_unalloc numeric(14,2);
begin
  if not (private.has_permission('purchases', 'edit') or private.is_main_admin()) then
    raise exception 'Permission denied: record supplier payment';
  end if;
  if p_amount_paid is null or p_amount_paid <= 0 then
    raise exception 'Amount paid must be greater than zero';
  end if;

  v_pay_num := private.next_doc_number('supplier_payment', coalesce(p_payment_date, current_date));

  insert into public.supplier_payments (
    voucher_number, payment_date, supplier_id, bank_account_id,
    payment_mode, account_name, amount_paid, unallocated_amount,
    transaction_ref, remarks, created_by
  )
  values (
    v_pay_num, coalesce(p_payment_date, current_date), p_supplier_id, p_bank_account_id,
    p_payment_mode, coalesce(p_account_name, ''), p_amount_paid, p_amount_paid,
    coalesce(p_transaction_ref, ''), p_remarks, (select auth.uid())
  )
  returning id into v_pay_id;

  for v_alloc in select * from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb))
  loop
    v_bill_id := (v_alloc->>'purchase_invoice_id')::uuid;
    v_alloc_amt := coalesce((v_alloc->>'allocated_amount')::numeric, 0);
    continue when v_alloc_amt <= 0;

    insert into public.supplier_payment_allocations (supplier_payment_id, purchase_invoice_id, allocated_amount)
    values (v_pay_id, v_bill_id, v_alloc_amt);

    update public.purchase_invoices
    set
      paid_amount = least(grand_total, paid_amount + v_alloc_amt),
      status = case
        when least(grand_total, paid_amount + v_alloc_amt) >= grand_total - 0.01 then 'Paid'
        when due_date < current_date then 'Overdue'
        else 'Partially Paid'
      end
    where id = v_bill_id and supplier_id = p_supplier_id and status <> 'Reversed';

    v_alloc_sum := v_alloc_sum + v_alloc_amt;
  end loop;

  v_unalloc := greatest(0, round(p_amount_paid - v_alloc_sum, 2));
  update public.supplier_payments set unallocated_amount = v_unalloc where id = v_pay_id;

  perform private.log_audit('Payments', 'Create', 'supplier_payments', v_pay_id, v_pay_num, 'Paid ' || p_amount_paid || ' via ' || p_payment_mode);
  return jsonb_build_object('id', v_pay_id, 'voucher_number', v_pay_num, 'unallocated_amount', v_unalloc);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Explicit RPC EXECUTE grants (revoke from PUBLIC & anon)
-- ---------------------------------------------------------------------------

revoke execute on function public.upsert_product_with_stock(jsonb) from public, anon;
revoke execute on function public.save_sales_order(uuid, uuid, date, date, jsonb, text, text) from public, anon;
revoke execute on function public.approve_sales_order(uuid) from public, anon;
revoke execute on function public.cancel_sales_order(uuid, text) from public, anon;
revoke execute on function public.delete_draft_sales_order(uuid) from public, anon;
revoke execute on function public.convert_order_to_invoice(uuid, date) from public, anon;
revoke execute on function public.cancel_sales_invoice(uuid, text) from public, anon;
revoke execute on function public.save_surgical_guide(jsonb, text) from public, anon;
revoke execute on function public.approve_surgical_guide(uuid) from public, anon;
revoke execute on function public.convert_surgical_guide_to_invoice(uuid, date) from public, anon;
revoke execute on function public.save_purchase_invoice(uuid, uuid, text, date, date, jsonb, text, boolean) from public, anon;
revoke execute on function public.reverse_purchase_invoice(uuid, text) from public, anon;
revoke execute on function public.create_credit_note(jsonb) from public, anon;
revoke execute on function public.create_debit_note(jsonb) from public, anon;
revoke execute on function public.create_stock_adjustment(uuid, text, numeric, text, date, uuid, uuid) from public, anon;
revoke execute on function public.record_customer_receipt(uuid, date, text, numeric, uuid, text, text, jsonb, text) from public, anon;
revoke execute on function public.record_supplier_payment(uuid, date, text, numeric, uuid, text, text, jsonb, text) from public, anon;

grant execute on function public.upsert_product_with_stock(jsonb) to authenticated;
grant execute on function public.save_sales_order(uuid, uuid, date, date, jsonb, text, text) to authenticated;
grant execute on function public.approve_sales_order(uuid) to authenticated;
grant execute on function public.cancel_sales_order(uuid, text) to authenticated;
grant execute on function public.delete_draft_sales_order(uuid) to authenticated;
grant execute on function public.convert_order_to_invoice(uuid, date) to authenticated;
grant execute on function public.cancel_sales_invoice(uuid, text) to authenticated;
grant execute on function public.save_surgical_guide(jsonb, text) to authenticated;
grant execute on function public.approve_surgical_guide(uuid) to authenticated;
grant execute on function public.convert_surgical_guide_to_invoice(uuid, date) to authenticated;
grant execute on function public.save_purchase_invoice(uuid, uuid, text, date, date, jsonb, text, boolean) to authenticated;
grant execute on function public.reverse_purchase_invoice(uuid, text) to authenticated;
grant execute on function public.create_credit_note(jsonb) to authenticated;
grant execute on function public.create_debit_note(jsonb) to authenticated;
grant execute on function public.create_stock_adjustment(uuid, text, numeric, text, date, uuid, uuid) to authenticated;
grant execute on function public.record_customer_receipt(uuid, date, text, numeric, uuid, text, text, jsonb, text) to authenticated;
grant execute on function public.record_supplier_payment(uuid, date, text, numeric, uuid, text, text, jsonb, text) to authenticated;
