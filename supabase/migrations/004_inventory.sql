-- Phase 2 Migration 004: Inventory batches, stock adjustments & immutable stock ledger
-- Supports UI: StockMovementPage, ProductsCatalogPage, FEFO batch logic in Sales Invoice RPC

create table public.product_batches (
  id uuid primary key default gen_random_uuid(),
  batch_number text not null,
  product_id uuid not null references public.products(id) on delete restrict,
  supplier_id uuid references public.suppliers(id) on delete set null,
  warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  purchase_date date,
  mfg_date date,
  expiry_date date,
  qty_received numeric(14,3) not null default 0 check (qty_received >= 0),
  qty_available numeric(14,3) not null default 0 check (qty_available >= 0),
  qty_reserved numeric(14,3) not null default 0 check (qty_reserved >= 0),
  purchase_cost numeric(14,2) not null default 0 check (purchase_cost >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, warehouse_id, batch_number)
);

create index idx_product_batches_product_fefo
  on public.product_batches (product_id, expiry_date)
  where qty_available > 0;
create index idx_product_batches_supplier_id on public.product_batches (supplier_id);
create index idx_product_batches_warehouse_id on public.product_batches (warehouse_id);

create trigger trg_product_batches_updated_at
  before update on public.product_batches
  for each row execute function private.set_updated_at();

create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  adjustment_number text not null unique,
  adjustment_date date not null default current_date,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  adjustment_type text not null check (adjustment_type in ('Increase', 'Decrease', 'Damage / Expiry Write-Off')),
  quantity numeric(14,3) not null check (quantity > 0),
  reason text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_stock_adjustments_product_id on public.stock_adjustments (product_id);
create index idx_stock_adjustments_batch_id on public.stock_adjustments (batch_id);
create index idx_stock_adjustments_warehouse_id on public.stock_adjustments (warehouse_id);
create index idx_stock_adjustments_created_by on public.stock_adjustments (created_by);
create index idx_stock_adjustments_date on public.stock_adjustments (adjustment_date desc);

-- Append-only immutable stock movement ledger
create table public.stock_ledger (
  id uuid primary key default gen_random_uuid(),
  txn_date date not null,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_id uuid references public.product_batches(id) on delete set null,
  warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  txn_type text not null check (txn_type in (
    'Opening Stock',
    'Purchase',
    'Purchase Edit',
    'Purchase Reversal',
    'Purchase Receipt',
    'Sales Dispatch',
    'Sales Invoice',
    'Sales Return',
    'Credit Note Return',
    'Purchase Return',
    'Debit Note Return',
    'Stock Adjustment',
    'Stock Transfer',
    'Damage / Expiry Write-Off'
  )),
  source_table text,
  source_id uuid,
  reference_number text not null,
  qty_in numeric(14,3) not null default 0 check (qty_in >= 0),
  qty_out numeric(14,3) not null default 0 check (qty_out >= 0),
  previous_stock numeric(14,3) not null,
  updated_stock numeric(14,3) not null,
  unit_cost numeric(14,2) not null default 0,
  remarks text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_stock_ledger_product_created on public.stock_ledger (product_id, created_at desc);
create index idx_stock_ledger_batch_id on public.stock_ledger (batch_id);
create index idx_stock_ledger_warehouse_id on public.stock_ledger (warehouse_id);
create index idx_stock_ledger_txn_date on public.stock_ledger (txn_date desc);
create index idx_stock_ledger_source on public.stock_ledger (source_table, source_id);
create index idx_stock_ledger_created_by on public.stock_ledger (created_by);
