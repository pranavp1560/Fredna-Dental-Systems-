-- Phase 2 Migration 002: Auth profiles, RBAC, organization settings, document sequences & audit logs
-- Supports UI: ERPLoginPage, SalesmanLoginPage, UserRolePage, UserManagementPage, SettingsPage

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  color text not null default 'blue' check (color in ('navy', 'blue', 'emerald', 'purple', 'orange')),
  is_main_admin boolean not null default false,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_roles_updated_at
  before update on public.roles
  for each row execute function private.set_updated_at();

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete cascade,
  module_key text not null check (module_key in (
    'dashboard',
    'orders',
    'invoices',
    'surgicalGuides',
    'purchases',
    'creditNotes',
    'debitNotes',
    'products',
    'stockMovement',
    'customers',
    'vendors',
    'productGroups',
    'productSubgroups',
    'surgicalGuideProducts',
    'reports',
    'tally',
    'userRoles',
    'userManagement',
    'settings',
    'importFeeds',
    'downloads'
  )),
  label text not null,
  special_label text,
  can_view boolean not null default false,
  can_add boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  can_approve boolean not null default false,
  can_import boolean not null default false,
  can_export boolean not null default false,
  can_print boolean not null default false,
  can_bulk_print boolean not null default false,
  can_generate_invoice boolean not null default false,
  can_special boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role_id, module_key)
);

create index idx_role_permissions_role_id on public.role_permissions (role_id);
create index idx_role_permissions_module_key on public.role_permissions (module_key);

create trigger trg_role_permissions_updated_at
  before update on public.role_permissions
  for each row execute function private.set_updated_at();

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  employee_id text unique,
  username text unique,
  full_name text not null,
  email text not null unique,
  phone text,
  role_id uuid not null references public.roles(id),
  department text not null default '',
  portal_access text not null default 'erp' check (portal_access in ('erp', 'salesman', 'both')),
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  can_edit_own_draft_orders boolean not null default true,
  can_delete_own_draft_orders boolean not null default false,
  can_view_outstanding boolean not null default true,
  can_apply_discount boolean not null default false,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_role_id on public.profiles (role_id);
create index idx_profiles_portal_status on public.profiles (portal_access, status);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  account_name text not null,
  bank_name text not null,
  account_number text not null,
  ifsc_code text not null,
  branch_name text not null default '',
  account_type text not null default 'Current' check (account_type in ('Current', 'Savings', 'OD / CC', 'Collection')),
  upi_id text,
  is_default boolean not null default false,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_bank_accounts_single_default
  on public.bank_accounts (is_default)
  where is_default = true;

create trigger trg_bank_accounts_updated_at
  before update on public.bank_accounts
  for each row execute function private.set_updated_at();

create table public.organization_settings (
  id smallint primary key default 1 check (id = 1),
  company_name text not null,
  tagline text not null default '',
  branch_name text not null default '',
  gstin text not null default '',
  pan text not null default '',
  drug_license_no text not null default '',
  address text not null default '',
  city text not null default '',
  state text not null default '',
  state_code char(2) not null default '27',
  pincode text not null default '',
  phone text not null default '',
  email text not null default '',
  website text not null default '',
  default_bank_account_id uuid references public.bank_accounts(id) on delete set null,
  bank_name text not null default '',
  bank_account_no text not null default '',
  ifsc_code text not null default '',
  bank_branch text not null default '',
  upi_id text not null default '',
  invoice_prefix text not null default 'INV-',
  order_prefix text not null default 'ORD-',
  surgical_guide_prefix text not null default 'SG-',
  purchase_prefix text not null default 'PUR-',
  credit_note_prefix text not null default 'CN-',
  debit_note_prefix text not null default 'DN-',
  quote_prefix text not null default 'QT-',
  po_prefix text not null default 'PO-',
  receipt_prefix text not null default 'RCP-',
  default_terms text not null default '',
  financial_year_start date not null default '2026-04-01',
  financial_year_end date not null default '2027-03-31',
  default_gst_rate numeric(5,2) not null default 12 check (default_gst_rate in (0, 5, 12, 18, 28)),
  default_uom text not null default 'PCS' check (default_uom in ('PCS', 'BOX', 'SET', 'KIT', 'PACK', 'ML', 'GM', 'TUBE')),
  allow_negative_stock boolean not null default false,
  require_approval_before_invoice boolean not null default true,
  auto_download_import_errors boolean not null default true,
  audit_trail_enabled boolean not null default true,
  tally_company_name text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index idx_org_settings_default_bank on public.organization_settings (default_bank_account_id);
create index idx_org_settings_updated_by on public.organization_settings (updated_by);

create trigger trg_org_settings_updated_at
  before update on public.organization_settings
  for each row execute function private.set_updated_at();

create table public.document_sequences (
  id uuid primary key default gen_random_uuid(),
  doc_type text not null check (doc_type in (
    'order',
    'invoice',
    'surgical_guide',
    'purchase',
    'credit_note',
    'debit_note',
    'receipt',
    'supplier_payment',
    'stock_adjustment',
    'import_feed'
  )),
  prefix text not null,
  financial_year text not null,
  next_number bigint not null default 1 check (next_number >= 1),
  min_digits smallint not null default 4 check (min_digits between 1 and 10),
  updated_at timestamptz not null default now(),
  unique (doc_type, financial_year)
);

create trigger trg_document_sequences_updated_at
  before update on public.document_sequences
  for each row execute function private.set_updated_at();

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  user_id uuid references public.profiles(id) on delete set null,
  user_name text not null default '',
  user_role_name text not null default '',
  module text not null,
  action text not null,
  entity_table text,
  entity_id uuid,
  reference_number text not null default '',
  details text not null default '',
  old_data jsonb,
  new_data jsonb
);

create index idx_audit_logs_occurred_at on public.audit_logs (occurred_at desc);
create index idx_audit_logs_module on public.audit_logs (module);
create index idx_audit_logs_user_id on public.audit_logs (user_id);
create index idx_audit_logs_entity on public.audit_logs (entity_table, entity_id);

-- Atomic FY-aware document number generator (replaces client getNextDocNumber & fixes bulk import duplicates)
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
begin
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

    insert into public.document_sequences (doc_type, prefix, financial_year, next_number, min_digits)
    values (p_doc_type, v_prefix, v_fy, 2, v_digits)
    on conflict (doc_type, financial_year) do update
      set next_number = public.document_sequences.next_number + 1
    returning prefix, next_number - 1, min_digits
      into v_prefix, v_num, v_digits;
  else
    update public.document_sequences
    set next_number = next_number + 1
    where doc_type = p_doc_type
      and financial_year = v_fy;
  end if;

  return v_prefix || lpad(v_num::text, v_digits, '0');
end;
$$;

revoke execute on function private.next_doc_number(text, date) from public, anon, authenticated;
