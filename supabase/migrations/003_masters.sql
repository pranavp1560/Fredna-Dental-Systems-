-- Phase 2 Migration 003: Master tables
-- Supports UI: ProductGroupsPage, ProductSubgroupsPage, SurgicalGuideProductsPage,
--              ProductsCatalogPage, ProductFormPage, CustomersMasterPage, CustomerDetailPage,
--              VendorsMasterPage, MasterFormPages, UserRolePage (salesman assignments)

create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  location text not null default '',
  city text not null default '',
  state text not null default '',
  manager_name text not null default '',
  is_default boolean not null default false,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_warehouses_single_default
  on public.warehouses (is_default)
  where is_default = true;

create trigger trg_warehouses_updated_at
  before update on public.warehouses
  for each row execute function private.set_updated_at();

create table public.product_groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_product_groups_updated_at
  before update on public.product_groups
  for each row execute function private.set_updated_at();

create table public.product_subgroups (
  id uuid primary key default gen_random_uuid(),
  product_group_id uuid not null references public.product_groups(id) on delete restrict,
  code text not null unique,
  name text not null,
  description text not null default '',
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_product_subgroups_group_id on public.product_subgroups (product_group_id);

create trigger trg_product_subgroups_updated_at
  before update on public.product_subgroups
  for each row execute function private.set_updated_at();

create table public.surgical_guide_products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  hsn_code text not null default '',
  gst_rate numeric(5,2) not null default 12 check (gst_rate in (0, 5, 12, 18, 28)),
  default_amount numeric(14,2) not null default 0 check (default_amount >= 0),
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_sg_products_updated_at
  before update on public.surgical_guide_products
  for each row execute function private.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  product_group_id uuid references public.product_groups(id) on delete set null,
  product_subgroup_id uuid references public.product_subgroups(id) on delete set null,
  brand text not null default '',
  hsn_code text not null default '',
  gst_rate numeric(5,2) not null default 12 check (gst_rate in (0, 5, 12, 18, 28)),
  uom text not null default 'PCS' check (uom in ('PCS', 'BOX', 'SET', 'KIT', 'PACK', 'ML', 'GM', 'TUBE')),
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
  mrp numeric(14,2) not null default 0 check (mrp >= 0),
  min_stock_level numeric(14,3) not null default 0 check (min_stock_level >= 0),
  current_stock numeric(14,3) not null default 0,
  reserved_stock numeric(14,3) not null default 0 check (reserved_stock >= 0),
  batch_tracking_enabled boolean not null default true,
  expiry_tracking_enabled boolean not null default true,
  default_warehouse_id uuid references public.warehouses(id) on delete set null,
  status text not null default 'Active' check (status in ('Active', 'Inactive', 'Discontinued')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_products_group_id on public.products (product_group_id);
create index idx_products_subgroup_id on public.products (product_subgroup_id);
create index idx_products_warehouse_id on public.products (default_warehouse_id);
create index idx_products_status on public.products (status);
create index idx_products_name on public.products (name);

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type text not null check (type in (
    'Dental Clinic',
    'Dentist',
    'Hospital',
    'Dealer',
    'Distributor',
    'Retail Customer'
  )),
  gstin text not null default '',
  contact_person text not null default '',
  phone text not null default '',
  email text not null default '',
  billing_address text not null default '',
  shipping_address text not null default '',
  city text not null default '',
  state text not null default '',
  state_code char(2) not null default '27',
  credit_limit numeric(14,2) not null default 0 check (credit_limit >= 0),
  credit_days integer not null default 30 check (credit_days >= 0),
  opening_balance numeric(14,2) not null default 0,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_customers_type on public.customers (type);
create index idx_customers_status on public.customers (status);
create index idx_customers_state_code on public.customers (state_code);
create index idx_customers_created_by on public.customers (created_by);
create index idx_customers_name on public.customers (name);

create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();

create table public.salesman_customer_assignments (
  id uuid primary key default gen_random_uuid(),
  salesman_user_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  unique (salesman_user_id, customer_id)
);

create index idx_sca_salesman_user_id on public.salesman_customer_assignments (salesman_user_id);
create index idx_sca_customer_id on public.salesman_customer_assignments (customer_id);
create index idx_sca_assigned_by on public.salesman_customer_assignments (assigned_by);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  gstin text not null default '',
  contact_person text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  city text not null default '',
  state text not null default '',
  state_code char(2) not null default '27',
  payment_terms text not null default 'Net 30',
  opening_balance numeric(14,2) not null default 0,
  category_focus text not null default '',
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_suppliers_status on public.suppliers (status);
create index idx_suppliers_state_code on public.suppliers (state_code);

create trigger trg_suppliers_updated_at
  before update on public.suppliers
  for each row execute function private.set_updated_at();
