-- Phase 2 Migration 008: Production-safe system defaults seed ONLY
-- NO demo products, NO demo customers, NO demo transactions, NO demo passwords.
-- Seeds: 5 roles, exact 21×11 role_permissions matrix (matching src/data/seed.ts),
--        singleton organization_settings, document_sequences for FY 2026-27,
--        and default WH-MUM warehouse.

-- 1. Roles (idempotent)
insert into public.roles (name, description, color, is_main_admin, is_system)
values
  ('Main Admin', 'Full unrestricted access across all ERP modules, user creation, permission governance, and invoiced order edits.', 'navy', true, true),
  ('Accounts Manager', 'Manage GST invoices, credit/debit notes, Tally XML/Excel exports, financial reports, and approve orders.', 'emerald', false, true),
  ('Sales Executive', 'Create and edit Draft orders & Surgical Guide cases, manage customers, and view stock & invoices.', 'blue', false, true),
  ('Warehouse Manager', 'Manage FDS products, purchases, stock movements, product groups/subgroups, and goods-return notes.', 'orange', false, true),
  ('Billing Operator', 'Generate invoices from Approved orders & Surgical Guides, print & bulk print A4 GST invoices.', 'purple', false, false)
on conflict (name) do nothing;

-- 2. Exact 21×11 Role Permission Matrix matching ERP_MODULES & INITIAL_ROLES in src/data/seed.ts
with modules (module_key, label, special_label) as (
  values
    ('dashboard', 'Dashboard', null),
    ('orders', 'Orders', 'Edit Invoiced Order'),
    ('invoices', 'Invoices', 'Cancel Invoice'),
    ('surgicalGuides', 'Surgical Guide', 'Edit Invoiced Guide'),
    ('purchases', 'Purchases', 'Reverse Purchase'),
    ('creditNotes', 'Credit Note', 'Inventory Return Impact'),
    ('debitNotes', 'Debit Note', 'Inventory Return Impact'),
    ('products', 'Products', null),
    ('stockMovement', 'Stock Movement', 'Manual Stock Adjust'),
    ('customers', 'Customers', null),
    ('vendors', 'Vendors', null),
    ('productGroups', 'Product Group', null),
    ('productSubgroups', 'Product Subgroup', null),
    ('surgicalGuideProducts', 'Surgical Guide Products', null),
    ('reports', 'Reports', null),
    ('tally', 'Tally Reports / Exports', null),
    ('userRoles', 'User Role', 'Add / Activate User'),
    ('userManagement', 'User Management', 'Modify Role Matrix'),
    ('settings', 'Settings', null),
    ('importFeeds', 'Import Feeds', null),
    ('downloads', 'Downloads', null)
)
insert into public.role_permissions (
  role_id, module_key, label, special_label,
  can_view, can_add, can_edit, can_delete, can_approve,
  can_import, can_export, can_print, can_bulk_print, can_generate_invoice, can_special
)
select
  r.id,
  m.module_key,
  m.label,
  m.special_label,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then
      case when m.module_key in ('userRoles', 'userManagement') then false else true end
    when 'Sales Executive' then
      case when m.module_key in ('userRoles', 'userManagement', 'settings', 'purchases', 'debitNotes', 'vendors') then false else true end
    when 'Warehouse Manager' then
      case when m.module_key in ('userRoles', 'userManagement', 'settings', 'tally') then false else true end
    when 'Billing Operator' then
      m.module_key in ('dashboard', 'products', 'customers', 'downloads', 'importFeeds', 'orders', 'surgicalGuides', 'invoices')
    else false
  end as can_view,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('orders', 'surgicalGuides', 'invoices', 'creditNotes', 'debitNotes', 'purchases', 'reports', 'tally', 'downloads', 'importFeeds')
    when 'Sales Executive' then m.module_key in ('orders', 'surgicalGuides', 'customers')
    when 'Warehouse Manager' then m.module_key in ('products', 'stockMovement', 'purchases', 'productGroups', 'productSubgroups', 'vendors', 'surgicalGuideProducts', 'creditNotes', 'debitNotes')
    when 'Billing Operator' then m.module_key = 'invoices'
    else false
  end as can_add,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('orders', 'surgicalGuides', 'invoices', 'creditNotes', 'debitNotes', 'purchases', 'reports', 'tally', 'downloads', 'importFeeds')
    when 'Sales Executive' then m.module_key in ('orders', 'surgicalGuides', 'customers')
    when 'Warehouse Manager' then m.module_key in ('products', 'stockMovement', 'purchases', 'productGroups', 'productSubgroups', 'vendors', 'surgicalGuideProducts', 'creditNotes', 'debitNotes')
    else false
  end as can_edit,
  r.name = 'Main Admin' as can_delete,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('orders', 'surgicalGuides', 'invoices')
    else false
  end as can_approve,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('creditNotes', 'debitNotes', 'purchases', 'reports', 'tally', 'downloads', 'importFeeds')
    when 'Sales Executive' then m.module_key in ('orders', 'surgicalGuides', 'customers')
    when 'Warehouse Manager' then m.module_key in ('products', 'stockMovement', 'purchases', 'productGroups', 'productSubgroups', 'vendors', 'surgicalGuideProducts')
    else false
  end as can_import,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key not in ('userRoles', 'userManagement', 'settings')
    when 'Sales Executive' then m.module_key in ('orders', 'surgicalGuides', 'customers', 'invoices', 'reports', 'downloads')
    when 'Warehouse Manager' then m.module_key in ('products', 'stockMovement', 'purchases', 'productGroups', 'productSubgroups', 'vendors', 'surgicalGuideProducts', 'reports', 'downloads')
    when 'Billing Operator' then m.module_key = 'invoices'
    else false
  end as can_export,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key not in ('userRoles', 'userManagement', 'settings')
    when 'Sales Executive' then m.module_key in ('orders', 'surgicalGuides', 'invoices')
    when 'Warehouse Manager' then m.module_key in ('creditNotes', 'debitNotes')
    when 'Billing Operator' then m.module_key in ('orders', 'surgicalGuides', 'invoices')
    else false
  end as can_print,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('orders', 'surgicalGuides', 'invoices', 'creditNotes', 'debitNotes', 'purchases', 'reports', 'tally', 'downloads', 'importFeeds')
    when 'Sales Executive' then m.module_key = 'invoices'
    when 'Billing Operator' then m.module_key in ('orders', 'surgicalGuides', 'invoices')
    else false
  end as can_bulk_print,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('orders', 'surgicalGuides', 'invoices')
    when 'Billing Operator' then m.module_key in ('orders', 'surgicalGuides')
    else false
  end as can_generate_invoice,
  case r.name
    when 'Main Admin' then true
    when 'Accounts Manager' then m.module_key in ('orders', 'surgicalGuides', 'creditNotes', 'debitNotes', 'purchases', 'reports', 'tally', 'downloads', 'importFeeds')
    when 'Warehouse Manager' then m.module_key in ('stockMovement', 'creditNotes', 'debitNotes')
    else false
  end as can_special
from public.roles r
cross join modules m
on conflict (role_id, module_key) do nothing;

-- 3. Singleton organization settings
insert into public.organization_settings (
  id, company_name, tagline, branch_name, city, state, state_code,
  invoice_prefix, order_prefix, surgical_guide_prefix, purchase_prefix,
  credit_note_prefix, debit_note_prefix, quote_prefix, po_prefix, receipt_prefix,
  financial_year_start, financial_year_end, default_gst_rate, default_uom,
  allow_negative_stock, require_approval_before_invoice, auto_download_import_errors, audit_trail_enabled,
  tally_company_name
)
values (
  1,
  'FREDNA DENTAL SYSTEMS PVT. LTD.',
  'Dental Business Management ERP',
  'Mumbai HQ (Andheri East)',
  'Mumbai',
  'Maharashtra',
  '27',
  'INV-', 'ORD-', 'SG-', 'PUR-', 'CN-', 'DN-', 'QT-', 'PO-', 'RCP-',
  '2026-04-01', '2027-03-31', 12, 'PCS',
  false, true, true, true,
  'FREDNA DENTAL SYSTEMS PVT. LTD.'
)
on conflict (id) do nothing;

-- 4. Atomic document sequences for FY 2026-27
insert into public.document_sequences (doc_type, prefix, financial_year, next_number, min_digits)
values
  ('order', 'ORD-', '2026-27', 1, 4),
  ('invoice', 'INV-', '2026-27', 1, 4),
  ('surgical_guide', 'SG-', '2026-27', 1, 4),
  ('purchase', 'PUR-', '2026-27', 1, 4),
  ('credit_note', 'CN-', '2026-27', 1, 4),
  ('debit_note', 'DN-', '2026-27', 1, 4),
  ('receipt', 'RCP-', '2026-27', 1, 4),
  ('supplier_payment', 'PAY-', '2026-27', 1, 4),
  ('stock_adjustment', 'ADJ-', '2026-27', 1, 4),
  ('import_feed', 'IMP-', '2026-27', 1, 4)
on conflict (doc_type, financial_year) do nothing;

-- 5. Default warehouse (referenced by products.default_warehouse_id & stock_ledger)
insert into public.warehouses (code, name, location, city, state, is_default, status)
values ('WH-MUM-01', 'Mumbai Central Hub (Andheri)', 'Marol MIDC, Andheri East', 'Mumbai', 'Maharashtra', true, 'Active')
on conflict (code) do nothing;
