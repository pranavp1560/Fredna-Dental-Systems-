-- Migration 011: Add include_gst toggle (default false) to orders, surgical guides & invoices
-- Preserves existing invoiced tax totals cleanly while defaulting all new orders to GST OFF.

alter table public.sales_orders
  add column if not exists include_gst boolean not null default false;

alter table public.surgical_guide_orders
  add column if not exists include_gst boolean not null default false;

alter table public.sales_invoices
  add column if not exists include_gst boolean not null default false;

-- Backfill existing records that already have GST applied
update public.sales_orders
set include_gst = true
where (cgst_total + sgst_total + igst_total) > 0;

update public.surgical_guide_orders
set include_gst = true
where (cgst_total + sgst_total + igst_total) > 0;

update public.sales_invoices
set include_gst = true
where (cgst_total + sgst_total + igst_total) > 0;

-- Drop old 7-arg overload so PostgREST resolves save_sales_order unambiguously
drop function if exists public.save_sales_order(uuid, uuid, date, date, jsonb, text, text);

create or replace function public.save_sales_order(
  p_order_id uuid default null,
  p_customer_id uuid default null,
  p_order_date date default current_date,
  p_expected_delivery_date date default null,
  p_items jsonb default '[]'::jsonb,
  p_notes text default null,
  p_adjustment_reason text default null,
  p_include_gst boolean default false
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
  v_include_gst boolean := coalesce(p_include_gst, false);
  v_eff_gst_rate numeric(5,2);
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
      salesman_user_id, status, include_gst, notes, created_by
    )
    values (
      v_order_num, coalesce(p_order_date, current_date), p_expected_delivery_date, p_customer_id,
      v_uid, 'Draft', v_include_gst, p_notes, v_uid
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

    if not v_is_erp and not v_profile.can_apply_discount then
      v_disc := 0;
    end if;

    v_eff_gst_rate := case when v_include_gst then v_prod.gst_rate else 0 end;
    v_gross := round(v_qty * v_rate, 2);
    v_taxable := round(v_gross - round((v_gross * v_disc) / 100.0, 2), 2);
    select g.cgst, g.sgst, g.igst, g.total_tax
      into v_cgst, v_sgst, v_igst, v_tax_total
    from private.calc_gst(v_taxable, v_eff_gst_rate, v_company_state, v_cust.state_code) g;

    insert into public.sales_order_items (
      order_id, product_id, batch_id, sku_snapshot, product_name_snapshot,
      hsn_code_snapshot, uom_snapshot, gst_rate_snapshot, batch_number_snapshot,
      qty, rate, discount_percent, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount
    )
    values (
      v_order_id, v_prod.id, nullif(v_item->>'batch_id', '')::uuid,
      v_prod.sku, v_prod.name, v_prod.hsn_code, v_prod.uom, v_eff_gst_rate,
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
    include_gst = v_include_gst,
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
        include_gst = v_include_gst,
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
    null, jsonb_build_object('grand_total', v_grand, 'status', v_status, 'include_gst', v_include_gst)
  );

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_num, 'status', v_status, 'grand_total', v_grand, 'include_gst', v_include_gst);
end;
$$;

revoke execute on function public.save_sales_order(uuid, uuid, date, date, jsonb, text, text, boolean) from public, anon;
grant execute on function public.save_sales_order(uuid, uuid, date, date, jsonb, text, text, boolean) to authenticated;

-- Update convert_order_to_invoice to propagate include_gst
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
  if not found then raise exception 'Sales order not found'; end if;
  if v_order.status = 'Invoiced' then raise exception 'Order % is already invoiced', v_order.order_number; end if;
  if v_order.status = 'Cancelled' then raise exception 'Cancelled order cannot be invoiced'; end if;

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
    order_reference, include_gst, subtotal, total_discount, taxable_amount,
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
    v_order.include_gst,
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

  for v_line in select * from public.sales_order_items where order_id = v_order.id
  loop
    select purchase_price into v_prod_cost from public.products where id = v_line.product_id;
    v_batch_id := v_line.batch_id;
    v_batch_num := v_line.batch_number_snapshot;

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
        update public.product_batches set qty_available = qty_available - v_take where id = v_b.id;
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

    perform private.apply_stock_change(
      coalesce(p_invoice_date, current_date), v_line.product_id, -v_line.qty,
      'Sales Invoice', 'sales_invoices', v_inv_id, v_inv_num,
      coalesce(v_prod_cost, 0), 'Invoiced from ' || v_order.order_number, null, null, null
    );

    if v_order.stock_reserved then
      update public.products set reserved_stock = greatest(0, reserved_stock - v_line.qty) where id = v_line.product_id;
    end if;
  end loop;

  update public.sales_orders set status = 'Invoiced', stock_reserved = false where id = v_order.id;
  perform private.log_audit('Invoices', 'Generate', 'sales_invoices', v_inv_id, v_inv_num, 'Generated from order ' || v_order.order_number);
  return jsonb_build_object('id', v_inv_id, 'invoice_number', v_inv_num, 'grand_total', v_order.grand_total);
end;
$$;

-- Update save_surgical_guide to honor include_gst (default false)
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
  v_include_gst boolean := coalesce((p_payload->>'include_gst')::boolean, false);
  v_amount numeric(14,2) := greatest(0, coalesce((p_payload->>'amount')::numeric, 0));
  v_courier numeric(14,2) := greatest(0, coalesce((p_payload->>'courier_charges')::numeric, 0));
  v_gst_rate numeric(5,2);
  v_eff_gst_rate numeric(5,2);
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
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  select * into v_cust from public.customers where id = (p_payload->>'customer_id')::uuid;
  if not found then raise exception 'Customer not found'; end if;

  if nullif(p_payload->>'surgical_guide_product_id', '') is not null then
    select * into v_sgp from public.surgical_guide_products where id = (p_payload->>'surgical_guide_product_id')::uuid;
  end if;

  select state_code into v_company_state from public.organization_settings where id = 1;
  v_gst_rate := coalesce((p_payload->>'gst_rate')::numeric, v_sgp.gst_rate, 12);
  v_eff_gst_rate := case when v_include_gst then v_gst_rate else 0 end;
  v_taxable := round(v_amount + v_courier, 2);

  select g.cgst, g.sgst, g.igst, g.total_tax
    into v_cgst, v_sgst, v_igst, v_tax_total
  from private.calc_gst(v_taxable, v_eff_gst_rate, v_company_state, v_cust.state_code) g;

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
      implant_system, teeth_count, scan_reference, amount, courier_charges, gst_rate, include_gst,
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
      v_amount, v_courier, v_gst_rate, v_include_gst,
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
    if not found then raise exception 'Surgical guide order not found'; end if;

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
      amount = v_amount, courier_charges = v_courier, gst_rate = v_gst_rate, include_gst = v_include_gst,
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
        'courierCharges', v_row.courier_charges,
        'gstRate', v_eff_gst_rate,
        'includeGst', v_include_gst
      );
      update public.sales_invoices
      set
        customer_id = v_cust.id,
        include_gst = v_include_gst,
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

-- Update convert_surgical_guide_to_invoice to propagate include_gst & courier details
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
  if not found then raise exception 'Surgical guide not found'; end if;
  if v_sg.order_status = 'Invoiced' then raise exception 'Surgical guide % is already invoiced', v_sg.guide_number; end if;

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
    'courierCharges', v_sg.courier_charges,
    'gstRate', case when v_sg.include_gst then v_sg.gst_rate else 0 end,
    'includeGst', v_sg.include_gst
  );

  insert into public.sales_invoices (
    invoice_number, invoice_date, due_date, customer_id,
    place_of_supply, place_of_supply_code, payment_terms,
    source_type, surgical_guide_order_id, bank_account_id,
    order_reference, surgical_guide_details, include_gst,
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
    v_sg.include_gst,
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
