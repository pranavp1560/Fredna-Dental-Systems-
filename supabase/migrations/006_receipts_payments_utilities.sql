-- Phase 2 Migration 006: Receipts, Supplier Payments (read by active ledgers/reports/Tally) & Utilities
-- Supports UI: CustomerDetailPage, CustomersMasterPage, VendorsMasterPage, ReportsCenterPage,
--              TallyReportsPage, ImportFeedsPage, ModuleImportPage, DownloadsPage, AppShell notifications

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  receipt_date date not null default current_date,
  customer_id uuid not null references public.customers(id) on delete restrict,
  bank_account_id uuid references public.bank_accounts(id) on delete set null,
  payment_mode text not null check (payment_mode in ('Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Card')),
  account_name text not null default '',
  amount_received numeric(14,2) not null check (amount_received > 0),
  unallocated_amount numeric(14,2) not null default 0 check (unallocated_amount >= 0),
  transaction_ref text not null default '',
  remarks text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_receipts_customer_date on public.receipts (customer_id, receipt_date desc);
create index idx_receipts_bank_account_id on public.receipts (bank_account_id);
create index idx_receipts_created_by on public.receipts (created_by);

create table public.receipt_allocations (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  sales_invoice_id uuid not null references public.sales_invoices(id) on delete restrict,
  allocated_amount numeric(14,2) not null check (allocated_amount > 0),
  created_at timestamptz not null default now(),
  unique (receipt_id, sales_invoice_id)
);

create index idx_receipt_allocations_receipt_id on public.receipt_allocations (receipt_id);
create index idx_receipt_allocations_invoice_id on public.receipt_allocations (sales_invoice_id);

create table public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  voucher_number text not null unique,
  payment_date date not null default current_date,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  bank_account_id uuid references public.bank_accounts(id) on delete set null,
  payment_mode text not null check (payment_mode in ('Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Card')),
  account_name text not null default '',
  amount_paid numeric(14,2) not null check (amount_paid > 0),
  unallocated_amount numeric(14,2) not null default 0 check (unallocated_amount >= 0),
  transaction_ref text not null default '',
  remarks text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_supplier_payments_supplier_date on public.supplier_payments (supplier_id, payment_date desc);
create index idx_supplier_payments_bank_account_id on public.supplier_payments (bank_account_id);
create index idx_supplier_payments_created_by on public.supplier_payments (created_by);

create table public.supplier_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  supplier_payment_id uuid not null references public.supplier_payments(id) on delete cascade,
  purchase_invoice_id uuid not null references public.purchase_invoices(id) on delete restrict,
  allocated_amount numeric(14,2) not null check (allocated_amount > 0),
  created_at timestamptz not null default now(),
  unique (supplier_payment_id, purchase_invoice_id)
);

create index idx_sp_allocations_payment_id on public.supplier_payment_allocations (supplier_payment_id);
create index idx_sp_allocations_bill_id on public.supplier_payment_allocations (purchase_invoice_id);

create table public.import_feeds (
  id uuid primary key default gen_random_uuid(),
  feed_number text not null unique,
  import_type text not null check (import_type in (
    'Orders',
    'Purchases',
    'Credit Notes',
    'Debit Notes',
    'Products',
    'Customers',
    'Vendors',
    'Product Groups',
    'Product Subgroups',
    'Surgical Guides',
    'Surgical Guide Products'
  )),
  module_key text not null,
  uploaded_file_name text not null,
  storage_path text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  uploaded_by_name text not null default '',
  total_records integer not null default 0 check (total_records >= 0),
  successful_records integer not null default 0 check (successful_records >= 0),
  failed_records integer not null default 0 check (failed_records >= 0),
  status text not null default 'Pending' check (status in (
    'Pending',
    'Processing',
    'Completed',
    'Completed with Errors',
    'Failed'
  )),
  notes text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index idx_import_feeds_uploaded_by on public.import_feeds (uploaded_by);
create index idx_import_feeds_created_at on public.import_feeds (created_at desc);
create index idx_import_feeds_type_status on public.import_feeds (import_type, status);

create table public.import_feed_rows (
  id uuid primary key default gen_random_uuid(),
  feed_id uuid not null references public.import_feeds(id) on delete cascade,
  row_number integer not null,
  status text not null check (status in ('valid', 'duplicate', 'invalid')),
  reason text,
  summary_label text not null default '',
  raw jsonb not null default '{}'::jsonb
);

create index idx_import_feed_rows_feed_status on public.import_feed_rows (feed_id, status, row_number);

create table public.downloads (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  file_type text not null check (file_type in (
    'Invoice PDF',
    'Bulk Invoice PDF',
    'Excel Export',
    'CSV Export',
    'Tally XML',
    'Report',
    'Import Error Report'
  )),
  module text not null,
  record_count integer,
  download_kind text not null check (download_kind in ('invoice-pdf', 'bulk-invoice-pdf', 'text', 'excel-json')),
  storage_path text,
  generated_by uuid references public.profiles(id) on delete set null,
  generated_by_name text not null default '',
  created_at timestamptz not null default now()
);

create index idx_downloads_generated_by on public.downloads (generated_by);
create index idx_downloads_created_at on public.downloads (created_at desc);
create index idx_downloads_module on public.downloads (module);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'danger', 'success')),
  route text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_notifications_user_unread on public.notifications (user_id, is_read, created_at desc);
create index idx_notifications_created_at on public.notifications (created_at desc);
