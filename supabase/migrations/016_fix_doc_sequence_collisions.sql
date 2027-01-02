-- Migration 016: Fix cross-financial-year document number collisions
-- Ensures private.next_doc_number never returns a duplicate document number
-- across financial years or after deletions/re-imports, using a per-doc-type
-- advisory lock and collision check against the target table.

create or replace function private.next_doc_number(p_doc_type text, p_doc_date date default current_date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fy text := private.get_financial_year(coalesce(p_doc_date, current_date));
  v_prefix text;
  v_num bigint;
  v_digits smallint;
  v_candidate text;
  v_exists boolean;
begin
  -- Serialize sequence allocation per doc_type to prevent concurrent collisions/deadlocks
  perform pg_advisory_xact_lock(hashtext('fds_doc_seq:' || p_doc_type));

  select ds.prefix, ds.next_number, ds.min_digits
    into v_prefix, v_num, v_digits
  from public.document_sequences ds
  where ds.doc_type = p_doc_type
    and ds.financial_year = v_fy
  for update;

  if not found then
    select case p_doc_type
      when 'order' then os.order_prefix
      when 'invoice' then os.invoice_prefix
      when 'surgical_guide' then os.surgical_guide_prefix
      when 'purchase' then os.purchase_prefix
      when 'credit_note' then os.credit_note_prefix
      when 'debit_note' then os.debit_note_prefix
      when 'receipt' then os.receipt_prefix
      when 'supplier_payment' then 'PAY-'
      when 'stock_adjustment' then 'ADJ-'
      when 'import_feed' then 'IMP-'
      else upper(left(p_doc_type, 3)) || '-'
    end
      into v_prefix
    from public.organization_settings os
    where os.id = 1;

    v_prefix := coalesce(v_prefix, upper(left(p_doc_type, 3)) || '-');
    v_digits := 4;

    -- Start from the highest existing sequence number across ALL financial years for this doc_type
    select coalesce(max(ds.next_number), 1)
      into v_num
    from public.document_sequences ds
    where ds.doc_type = p_doc_type;

    insert into public.document_sequences (doc_type, prefix, financial_year, next_number, min_digits)
    values (p_doc_type, v_prefix, v_fy, v_num, v_digits)
    on conflict (doc_type, financial_year) do update
      set next_number = greatest(public.document_sequences.next_number, excluded.next_number)
    returning prefix, next_number, min_digits
      into v_prefix, v_num, v_digits;
  end if;

  -- Also ensure v_num is at least the max next_number seen across all FY rows of this doc_type
  select greatest(v_num, coalesce(max(ds.next_number), 1))
    into v_num
  from public.document_sequences ds
  where ds.doc_type = p_doc_type;

  -- Advance past any existing number in the target table (handles historical gaps/deletes)
  loop
    v_candidate := v_prefix || lpad(v_num::text, v_digits, '0');
    v_exists := false;

    if p_doc_type = 'surgical_guide' then
      select exists(select 1 from public.surgical_guide_orders where guide_number = v_candidate) into v_exists;
    elsif p_doc_type = 'order' then
      select exists(select 1 from public.sales_orders where order_number = v_candidate) into v_exists;
    elsif p_doc_type = 'invoice' then
      select exists(select 1 from public.sales_invoices where invoice_number = v_candidate) into v_exists;
    elsif p_doc_type = 'purchase' then
      select exists(select 1 from public.purchase_invoices where bill_number = v_candidate) into v_exists;
    elsif p_doc_type = 'credit_note' then
      select exists(select 1 from public.credit_notes where credit_note_number = v_candidate) into v_exists;
    elsif p_doc_type = 'debit_note' then
      select exists(select 1 from public.debit_notes where debit_note_number = v_candidate) into v_exists;
    end if;

    exit when not v_exists;
    v_num := v_num + 1;
  end loop;

  update public.document_sequences
  set next_number = v_num + 1
  where doc_type = p_doc_type
    and financial_year = v_fy;

  return v_candidate;
end;
$$;
