-- Phase 2 Migration 005: Core Operations (Sales Orders, Surgical Guides, Invoices, Purchases, Credit/Debit Notes)
-- Supports UI: OrdersPage, OrderFormPage, SurgicalGuidePage, SurgicalGuideFormPage, InvoicesPage,
--              PurchasesPage, PurchaseFormPage, CreditNotesPage, CreditNoteFormPage, DebitNotesPage,
--              DebitNoteFormPage, SalesmanHomePage, SalesmanNewOrderPage, SalesmanOrdersPage, DashboardPage

create table public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  order_date date not null default current_date,
  expected_delivery_date date,
  customer_id uuid not null references public.customers(id) on delete restrict,
  salesman_user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'Draft' check (status in ('Draft', 'Approved', 'Invoiced', 'Cancelled')),
  subtotal numeric(14,2) not null default 0,
  total_discount numeric(14,2) not null default 0,
  taxable_amount numeric(14,2) not null default 0,
  cgst_total numeric(14,2) not null default 0,
  sgst_total numeric(14,2) not null default 0,
  igst_total numeric(14,2) not null default 0,
  round_off numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  stock_reserved boolean not null default false,
  delivery_challan_number text,
  dispatch_date date,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  last_edited_by uuid references public.profiles(id) on delete set null,
  last_edited_at timestamptz,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_sales_orders_customer_id on public.sales_orders (customer_id);
create index idx_sales_orders_salesman_date on public.sales_orders (salesman_user_id, order_date desc);
create index idx_sales_orders_status on public.sales_orders (status);
create index idx_sales_orders_order_date on public.sales_orders (order_date desc);
create index idx_sales_orders_approved_by on public.sales_orders (approved_by);
create index idx_sales_orders_last_edited_by on public.sales_orders (last_edited_by);
create index idx_sales_orders_created_by on public.sales_orders (created_by);

create trigger trg_sales_orders_updated_at
  before update on public.sales_orders
  for each row execute function private.set_updated_at();

create table public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  sku_snapshot text not null,
  product_name_snapshot text not null,
  hsn_code_snapshot text not null default '',
  uom_snapshot text not null default 'PCS',
  gst_rate_snapshot numeric(5,2) not null check (gst_rate_snapshot in (0, 5, 12, 18, 28)),
  batch_number_snapshot text,
  qty numeric(14,3) not null check (qty > 0),
  rate numeric(14,2) not null check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  taxable_amount numeric(14,2) not null default 0,
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0
);

create index idx_sales_order_items_order_id on public.sales_order_items (order_id);
create index idx_sales_order_items_product_id on public.sales_order_items (product_id);
create index idx_sales_order_items_batch_id on public.sales_order_items (batch_id);

create table public.surgical_guide_orders (
  id uuid primary key default gen_random_uuid(),
  guide_number text not null unique,
  order_date date not null default current_date,
  expected_date date,
  customer_id uuid not null references public.customers(id) on delete restrict,
  surgical_guide_product_id uuid references public.surgical_guide_products(id) on delete set null,
  product_description text not null default '',
  hsn_code text not null default '',
  patient_name text not null default '',
  doctor_name text not null default '',
  case_type text not null default 'Single Implant Guide' check (case_type in (
    'Single Implant Guide',
    'Multiple Implant Guide',
    'Full Arch Bone-Supported',
    'Sinus / Pterygoid Guide',
    'Tooth-Supported Guide'
  )),
  arch_type text not null default 'Maxilla (Upper)' check (arch_type in (
    'Maxilla (Upper)',
    'Mandible (Lower)',
    'Dual Arch'
  )),
  implant_system text not null default '',
  teeth_count integer not null default 1 check (teeth_count >= 0),
  scan_reference text not null default '',
  amount numeric(14,2) not null default 0 check (amount >= 0),
  courier_charges numeric(14,2) not null default 0 check (courier_charges >= 0),
  gst_rate numeric(5,2) not null default 12 check (gst_rate in (0, 5, 12, 18, 28)),
  taxable_amount numeric(14,2) not null default 0,
  cgst_total numeric(14,2) not null default 0,
  sgst_total numeric(14,2) not null default 0,
  igst_total numeric(14,2) not null default 0,
  round_off numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  order_status text not null default 'Draft' check (order_status in ('Draft', 'Approved', 'Invoiced')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_sg_orders_customer_id on public.surgical_guide_orders (customer_id);
create index idx_sg_orders_sgp_id on public.surgical_guide_orders (surgical_guide_product_id);
create index idx_sg_orders_status on public.surgical_guide_orders (order_status);
create index idx_sg_orders_date on public.surgical_guide_orders (order_date desc);
create index idx_sg_orders_approved_by on public.surgical_guide_orders (approved_by);
create index idx_sg_orders_created_by on public.surgical_guide_orders (created_by);

create trigger trg_sg_orders_updated_at
  before update on public.surgical_guide_orders
  for each row execute function private.set_updated_at();

create table public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  invoice_date date not null default current_date,
  due_date date not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  place_of_supply text not null,
  place_of_supply_code char(2) not null,
  payment_terms text not null default 'Net 30',
  source_type text not null default 'Direct' check (source_type in ('Order', 'Surgical Guide', 'Direct')),
  sales_order_id uuid references public.sales_orders(id) on delete set null,
  surgical_guide_order_id uuid references public.surgical_guide_orders(id) on delete set null,
  salesman_user_id uuid references public.profiles(id) on delete set null,
  bank_account_id uuid references public.bank_accounts(id) on delete set null,
  order_reference text,
  dispatch_reference text,
  surgical_guide_details jsonb,
  subtotal numeric(14,2) not null default 0,
  total_discount numeric(14,2) not null default 0,
  taxable_amount numeric(14,2) not null default 0,
  cgst_total numeric(14,2) not null default 0,
  sgst_total numeric(14,2) not null default 0,
  igst_total numeric(14,2) not null default 0,
  round_off numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  stock_deducted boolean not null default false,
  status text not null default 'Unpaid' check (status in ('Paid', 'Partially Paid', 'Unpaid', 'Overdue', 'Cancelled')),
  cancelled_reason text,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (source_type = 'Order' and surgical_guide_order_id is null) or
    (source_type = 'Surgical Guide' and sales_order_id is null) or
    (source_type = 'Direct')
  )
);

-- Prevent double-invoicing the same active order or surgical guide
create unique index idx_sales_invoices_unique_order
  on public.sales_invoices (sales_order_id)
  where sales_order_id is not null and status <> 'Cancelled';

create unique index idx_sales_invoices_unique_sg
  on public.sales_invoices (surgical_guide_order_id)
  where surgical_guide_order_id is not null and status <> 'Cancelled';

create index idx_sales_invoices_customer_date on public.sales_invoices (customer_id, invoice_date desc);
create index idx_sales_invoices_salesman_id on public.sales_invoices (salesman_user_id);
create index idx_sales_invoices_bank_account_id on public.sales_invoices (bank_account_id);
create index idx_sales_invoices_status_due on public.sales_invoices (status, due_date);
create index idx_sales_invoices_source_type on public.sales_invoices (source_type);
create index idx_sales_invoices_cancelled_by on public.sales_invoices (cancelled_by);
create index idx_sales_invoices_created_by on public.sales_invoices (created_by);

create trigger trg_sales_invoices_updated_at
  before update on public.sales_invoices
  for each row execute function private.set_updated_at();

create table public.sales_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  sku_snapshot text not null,
  product_name_snapshot text not null,
  hsn_code_snapshot text not null default '',
  uom_snapshot text not null default 'PCS',
  gst_rate_snapshot numeric(5,2) not null check (gst_rate_snapshot in (0, 5, 12, 18, 28)),
  batch_number_snapshot text,
  qty numeric(14,3) not null check (qty > 0),
  rate numeric(14,2) not null check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  taxable_amount numeric(14,2) not null default 0,
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0
);

create index idx_sales_invoice_items_invoice_id on public.sales_invoice_items (invoice_id);
create index idx_sales_invoice_items_product_id on public.sales_invoice_items (product_id);
create index idx_sales_invoice_items_batch_id on public.sales_invoice_items (batch_id);

create table public.purchase_invoices (
  id uuid primary key default gen_random_uuid(),
  bill_number text not null unique,
  supplier_invoice_number text not null,
  bill_date date not null default current_date,
  due_date date not null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  warehouse_id uuid references public.warehouses(id) on delete set null,
  grn_reference text,
  stock_posted boolean not null default false,
  taxable_amount numeric(14,2) not null default 0,
  cgst_total numeric(14,2) not null default 0,
  sgst_total numeric(14,2) not null default 0,
  igst_total numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  status text not null default 'Unpaid' check (status in ('Paid', 'Partially Paid', 'Unpaid', 'Overdue', 'Reversed')),
  reversed_reason text,
  reversed_at timestamptz,
  reversed_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_purchase_invoices_unique_vendor_bill
  on public.purchase_invoices (supplier_id, supplier_invoice_number)
  where status <> 'Reversed';

create index idx_purchase_invoices_supplier_date on public.purchase_invoices (supplier_id, bill_date desc);
create index idx_purchase_invoices_warehouse_id on public.purchase_invoices (warehouse_id);
create index idx_purchase_invoices_status on public.purchase_invoices (status);
create index idx_purchase_invoices_reversed_by on public.purchase_invoices (reversed_by);
create index idx_purchase_invoices_created_by on public.purchase_invoices (created_by);

create trigger trg_purchase_invoices_updated_at
  before update on public.purchase_invoices
  for each row execute function private.set_updated_at();

create table public.purchase_invoice_items (
  id uuid primary key default gen_random_uuid(),
  purchase_invoice_id uuid not null references public.purchase_invoices(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  sku_snapshot text not null,
  product_name_snapshot text not null,
  hsn_code_snapshot text not null default '',
  uom_snapshot text not null default 'PCS',
  gst_rate_snapshot numeric(5,2) not null check (gst_rate_snapshot in (0, 5, 12, 18, 28)),
  batch_number_snapshot text,
  qty numeric(14,3) not null check (qty > 0),
  rate numeric(14,2) not null check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  taxable_amount numeric(14,2) not null default 0,
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0
);

create index idx_purchase_invoice_items_bill_id on public.purchase_invoice_items (purchase_invoice_id);
create index idx_purchase_invoice_items_product_id on public.purchase_invoice_items (product_id);
create index idx_purchase_invoice_items_batch_id on public.purchase_invoice_items (batch_id);

create table public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  credit_note_number text not null unique,
  note_date date not null default current_date,
  customer_id uuid not null references public.customers(id) on delete restrict,
  sales_invoice_id uuid references public.sales_invoices(id) on delete set null,
  note_kind text not null check (note_kind in ('Goods Return', 'Financial Adjustment')),
  affects_inventory boolean not null default false,
  reason text not null default '',
  taxable_amount numeric(14,2) not null default 0,
  cgst_total numeric(14,2) not null default 0,
  sgst_total numeric(14,2) not null default 0,
  igst_total numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  adjusted_amount numeric(14,2) not null default 0,
  status text not null default 'Adjusted' check (status in ('Open', 'Adjusted', 'Cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_credit_notes_customer_date on public.credit_notes (customer_id, note_date desc);
create index idx_credit_notes_invoice_id on public.credit_notes (sales_invoice_id);
create index idx_credit_notes_created_by on public.credit_notes (created_by);

create table public.credit_note_items (
  id uuid primary key default gen_random_uuid(),
  credit_note_id uuid not null references public.credit_notes(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  sku_snapshot text not null,
  product_name_snapshot text not null,
  hsn_code_snapshot text not null default '',
  uom_snapshot text not null default 'PCS',
  gst_rate_snapshot numeric(5,2) not null check (gst_rate_snapshot in (0, 5, 12, 18, 28)),
  batch_number_snapshot text,
  qty numeric(14,3) not null check (qty > 0),
  rate numeric(14,2) not null check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  taxable_amount numeric(14,2) not null default 0,
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0
);

create index idx_credit_note_items_cn_id on public.credit_note_items (credit_note_id);
create index idx_credit_note_items_product_id on public.credit_note_items (product_id);
create index idx_credit_note_items_batch_id on public.credit_note_items (batch_id);

create table public.debit_notes (
  id uuid primary key default gen_random_uuid(),
  debit_note_number text not null unique,
  note_date date not null default current_date,
  vendor_id uuid not null references public.suppliers(id) on delete restrict,
  purchase_invoice_id uuid references public.purchase_invoices(id) on delete set null,
  note_kind text not null check (note_kind in ('Goods Return', 'Financial Adjustment')),
  affects_inventory boolean not null default false,
  reason text not null default '',
  taxable_amount numeric(14,2) not null default 0,
  cgst_total numeric(14,2) not null default 0,
  sgst_total numeric(14,2) not null default 0,
  igst_total numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  status text not null default 'Adjusted' check (status in ('Open', 'Adjusted', 'Cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_debit_notes_vendor_date on public.debit_notes (vendor_id, note_date desc);
create index idx_debit_notes_purchase_id on public.debit_notes (purchase_invoice_id);
create index idx_debit_notes_created_by on public.debit_notes (created_by);

create table public.debit_note_items (
  id uuid primary key default gen_random_uuid(),
  debit_note_id uuid not null references public.debit_notes(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  sku_snapshot text not null,
  product_name_snapshot text not null,
  hsn_code_snapshot text not null default '',
  uom_snapshot text not null default 'PCS',
  gst_rate_snapshot numeric(5,2) not null check (gst_rate_snapshot in (0, 5, 12, 18, 28)),
  batch_number_snapshot text,
  qty numeric(14,3) not null check (qty > 0),
  rate numeric(14,2) not null check (rate >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  taxable_amount numeric(14,2) not null default 0,
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0
);

create index idx_debit_note_items_dn_id on public.debit_note_items (debit_note_id);
create index idx_debit_note_items_product_id on public.debit_note_items (product_id);
create index idx_debit_note_items_batch_id on public.debit_note_items (batch_id);
