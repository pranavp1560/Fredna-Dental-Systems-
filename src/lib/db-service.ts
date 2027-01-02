import { sanitizeFilename } from '@/lib/security'
import { supabase } from '@/lib/supabase'
import type {
  AppNotification,
  AppUser,
  AuditLogEntry,
  BankAccount,
  CompanySettings,
  CreditNote,
  Customer,
  DebitNote,
  DownloadItem,
  ERPState,
  ImportFeedItem,
  ImportFeedRowSnapshot,
  LineItemBase,
  ModuleKey,
  Product,
  ProductBatch,
  ProductGroup,
  ProductSubgroup,
  PurchaseInvoice,
  ReceiptEntry,
  RoleDefinition,
  RoleModulePermission,
  SalesInvoice,
  SalesOrder,
  StockAdjustment,
  StockLedgerEntry,
  Supplier,
  SupplierPaymentEntry,
  SurgicalGuideOrder,
  SurgicalGuideProduct,
  Warehouse,
} from '@/types/erp'

export const DEFAULT_EMPTY_SETTINGS: CompanySettings = {
  companyName: 'FREDNA DENTAL SYSTEMS PVT. LTD.',
  tagline: 'Dental Business Management ERP',
  branchName: 'Mumbai HQ (Andheri East)',
  gstin: '',
  pan: '',
  drugLicenseNo: '',
  address: '',
  city: 'Mumbai',
  state: 'Maharashtra',
  stateCode: '27',
  pincode: '',
  phone: '',
  email: '',
  website: '',
  bankName: '',
  bankAccountNo: '',
  ifscCode: '',
  bankBranch: '',
  upiId: '',
  invoicePrefix: 'INV-',
  orderPrefix: 'ORD-',
  surgicalGuidePrefix: 'SG-',
  purchasePrefix: 'PUR-',
  creditNotePrefix: 'CN-',
  debitNotePrefix: 'DN-',
  quotePrefix: 'QT-',
  poPrefix: 'PO-',
  receiptPrefix: 'RCP-',
  defaultTerms: '',
  financialYearStart: '2026-04-01',
  financialYearEnd: '2027-03-31',
  activeBranchId: '',
  defaultGstRate: 12,
  defaultUom: 'PCS',
  allowNegativeStock: false,
  requireApprovalBeforeInvoice: true,
  autoDownloadImportErrors: true,
  auditTrailEnabled: true,
}

export function createEmptyERPState(): ERPState {
  return {
    products: [],
    productGroups: [],
    productSubgroups: [],
    surgicalGuideProducts: [],
    customers: [],
    suppliers: [],
    warehouses: [],
    batches: [],
    stockLedger: [],
    salesOrders: [],
    surgicalGuides: [],
    quotations: [],
    salesInvoices: [],
    salesReturns: [],
    creditNotes: [],
    debitNotes: [],
    purchaseOrders: [],
    grns: [],
    purchaseInvoices: [],
    purchaseReturns: [],
    receipts: [],
    supplierPayments: [],
    stockAdjustments: [],
    stockTransfers: [],
    priceLists: [],
    channelPriceOverrides: {},
    expenses: [],
    companySettings: DEFAULT_EMPTY_SETTINGS,
    bankAccounts: [],
    users: [],
    roles: [],
    activeUserId: '',
    authSession: { authenticated: false, portal: null, userId: null },
    auditTrail: [],
    importFeeds: [],
    downloads: [],
    notifications: [],
  }
}

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

// Safely run a Supabase read; RLS-denied tables simply return [] without crashing hydration
async function safeSelect<T = Record<string, unknown>>(
  table: string,
  columns = '*',
  build?: (q: any) => any
): Promise<T[]> {
  let query: any = supabase.from(table).select(columns)
  if (build) query = build(query)
  const { data, error } = await query
  if (error) {
    // 42501 / PGRST errors on restricted modules are expected for scoped roles
    if (import.meta.env.DEV && error.code !== '42501' && error.code !== 'PGRST116') {
      console.warn(`[supabase] read ${table}:`, error.message)
    }
    return []
  }
  return (data || []) as T[]
}

// Paginated reader so tables exceeding PostgREST's 1,000-row cap (e.g. products) load completely
async function safeSelectAll<T = Record<string, unknown>>(
  table: string,
  columns = '*',
  build?: (q: any) => any,
  pageSize = 1000
): Promise<T[]> {
  const all: T[] = []
  let from = 0
  while (true) {
    let query: any = supabase.from(table).select(columns)
    if (build) query = build(query)
    query = query.range(from, from + pageSize - 1)
    const { data, error } = await query
    if (error) {
      if (import.meta.env.DEV && error.code !== '42501' && error.code !== 'PGRST116') {
        console.warn(`[supabase] read ${table} (${from}):`, error.message)
      }
      return all
    }
    const page = (data || []) as T[]
    all.push(...page)
    if (page.length < pageSize) break
    from += pageSize
  }
  return all
}

function mapLineItem(r: any): LineItemBase {
  return {
    id: r.id,
    productId: r.product_id,
    sku: r.sku_snapshot,
    productName: r.product_name_snapshot,
    hsnCode: r.hsn_code_snapshot || '',
    uom: r.uom_snapshot || 'PCS',
    qty: num(r.qty),
    rate: num(r.rate),
    discountPercent: num(r.discount_percent),
    gstRate: num(r.gst_rate_snapshot, 12) as LineItemBase['gstRate'],
    taxableAmount: num(r.taxable_amount),
    cgstAmount: num(r.cgst_amount),
    sgstAmount: num(r.sgst_amount),
    igstAmount: num(r.igst_amount),
    totalAmount: num(r.total_amount),
    batchId: r.batch_id ?? undefined,
    batchNumber: r.batch_number_snapshot ?? undefined,
  }
}

function formatTs(ts?: string | null): string {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return String(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function mapDbSettings(row: any | null): CompanySettings {
  if (!row) return DEFAULT_EMPTY_SETTINGS
  return {
    companyName: row.company_name || DEFAULT_EMPTY_SETTINGS.companyName,
    tagline: row.tagline || '',
    branchName: row.branch_name || '',
    gstin: row.gstin || '',
    pan: row.pan || '',
    drugLicenseNo: row.drug_license_no || '',
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    stateCode: (row.state_code || '27').trim(),
    pincode: row.pincode || '',
    phone: row.phone || '',
    email: row.email || '',
    website: row.website || '',
    bankName: row.bank_name || '',
    bankAccountNo: row.bank_account_no || '',
    ifscCode: row.ifsc_code || '',
    bankBranch: row.bank_branch || '',
    upiId: row.upi_id || '',
    invoicePrefix: row.invoice_prefix || 'INV-',
    orderPrefix: row.order_prefix || 'ORD-',
    surgicalGuidePrefix: row.surgical_guide_prefix || 'SG-',
    purchasePrefix: row.purchase_prefix || 'PUR-',
    creditNotePrefix: row.credit_note_prefix || 'CN-',
    debitNotePrefix: row.debit_note_prefix || 'DN-',
    quotePrefix: row.quote_prefix || 'QT-',
    poPrefix: row.po_prefix || 'PO-',
    receiptPrefix: row.receipt_prefix || 'RCP-',
    defaultTerms: row.default_terms || '',
    financialYearStart: row.financial_year_start || '2026-04-01',
    financialYearEnd: row.financial_year_end || '2027-03-31',
    activeBranchId: row.default_bank_account_id || '',
    defaultGstRate: num(row.default_gst_rate, 12) as CompanySettings['defaultGstRate'],
    defaultUom: row.default_uom || 'PCS',
    allowNegativeStock: Boolean(row.allow_negative_stock),
    requireApprovalBeforeInvoice: Boolean(row.require_approval_before_invoice),
    autoDownloadImportErrors: Boolean(row.auto_download_import_errors),
    auditTrailEnabled: Boolean(row.audit_trail_enabled),
  }
}

export async function loadERPDataFromSupabase(): Promise<ERPState> {
  const [
    settingsRows,
    bankRows,
    warehouseRows,
    roleRows,
    permRows,
    profileRows,
    assignRows,
    groupRows,
    subgroupRows,
    sgpRows,
    productRows,
    batchRows,
    customerRows,
    supplierRows,
    orderRows,
    orderItemRows,
    sgOrderRows,
    invoiceRows,
    invoiceItemRows,
    purchaseRows,
    purchaseItemRows,
    cnRows,
    cnItemRows,
    dnRows,
    dnItemRows,
    receiptRows,
    receiptAllocRows,
    spRows,
    spAllocRows,
    stockAdjRows,
    stockLedgerRows,
    auditRows,
    feedRows,
    feedItemRows,
    downloadRows,
    notifRows,
  ] = await Promise.all([
    safeSelect('organization_settings'),
    safeSelect('bank_accounts', '*', (q) => q.order('is_default', { ascending: false }).order('created_at')),
    safeSelect('warehouses', '*', (q) => q.order('is_default', { ascending: false }).order('code')),
    safeSelect('roles', '*', (q) => q.order('created_at')),
    safeSelect('role_permissions'),
    safeSelect('profiles', '*', (q) => q.order('created_at')),
    safeSelect('salesman_customer_assignments'),
    safeSelectAll('product_groups', '*', (q) => q.order('code').order('id')),
    safeSelectAll('product_subgroups', '*', (q) => q.order('code').order('id')),
    safeSelect('surgical_guide_products', '*', (q) => q.order('code')),
    safeSelectAll('products', '*', (q) => q.order('sku').order('id')),
    safeSelectAll('product_batches', '*', (q) => q.order('expiry_date', { ascending: true }).order('id')),
    safeSelectAll('customers', '*', (q) => q.order('code').order('id')),
    safeSelectAll('suppliers', '*', (q) => q.order('code').order('id')),
    safeSelectAll('sales_orders', '*', (q) => q.order('order_date', { ascending: false }).order('created_at', { ascending: false }).order('id')),
    safeSelectAll('sales_order_items', '*', (q) => q.order('id')),
    safeSelectAll('surgical_guide_orders', '*', (q) => q.order('order_date', { ascending: false }).order('created_at', { ascending: false }).order('id')),
    safeSelectAll('sales_invoices', '*', (q) => q.order('invoice_date', { ascending: false }).order('created_at', { ascending: false }).order('id')),
    safeSelectAll('sales_invoice_items', '*', (q) => q.order('id')),
    safeSelectAll('purchase_invoices', '*', (q) => q.order('bill_date', { ascending: false }).order('created_at', { ascending: false }).order('id')),
    safeSelectAll('purchase_invoice_items', '*', (q) => q.order('id')),
    safeSelectAll('credit_notes', '*', (q) => q.order('note_date', { ascending: false }).order('created_at', { ascending: false }).order('id')),
    safeSelectAll('credit_note_items', '*', (q) => q.order('id')),
    safeSelectAll('debit_notes', '*', (q) => q.order('note_date', { ascending: false }).order('created_at', { ascending: false }).order('id')),
    safeSelectAll('debit_note_items', '*', (q) => q.order('id')),
    safeSelect('receipts', '*', (q) => q.order('receipt_date', { ascending: false })),
    safeSelect('receipt_allocations'),
    safeSelect('supplier_payments', '*', (q) => q.order('payment_date', { ascending: false })),
    safeSelect('supplier_payment_allocations'),
    safeSelect('stock_adjustments', '*', (q) => q.order('adjustment_date', { ascending: false }).order('created_at', { ascending: false })),
    safeSelect('stock_ledger', '*', (q) => q.order('txn_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000)),
    safeSelect('audit_logs', '*', (q) => q.order('occurred_at', { ascending: false }).limit(1000)),
    safeSelect('import_feeds', '*', (q) => q.order('created_at', { ascending: false }).limit(500)),
    safeSelectAll('import_feed_rows', '*', (q) => q.order('row_number', { ascending: true }).order('id')),
    safeSelect('downloads', '*', (q) => q.order('created_at', { ascending: false }).limit(500)),
    safeSelect('notifications', '*', (q) => q.order('created_at', { ascending: false }).limit(100)),
  ])

  const defaultWhId = (warehouseRows[0] as any)?.id || ''

  // Group permissions by role_id once in O(P) instead of O(R * P) filtering
  const permsByRole = new Map<string, RoleModulePermission[]>()
  for (const p of permRows as any[]) {
    const list = permsByRole.get(p.role_id) || []
    list.push({
      module: p.module_key as ModuleKey,
      label: p.label,
      specialLabel: p.special_label ?? undefined,
      view: Boolean(p.can_view),
      add: Boolean(p.can_add),
      edit: Boolean(p.can_edit),
      delete: Boolean(p.can_delete),
      approve: Boolean(p.can_approve),
      import: Boolean(p.can_import),
      export: Boolean(p.can_export),
      print: Boolean(p.can_print),
      bulkPrint: Boolean(p.can_bulk_print),
      generateInvoice: Boolean(p.can_generate_invoice),
      special: Boolean(p.can_special),
    })
    permsByRole.set(p.role_id, list)
  }

  const roles: RoleDefinition[] = roleRows.map((r: any) => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    isMainAdmin: Boolean(r.is_main_admin),
    isSystem: Boolean(r.is_system),
    color: r.color || 'blue',
    permissions: permsByRole.get(r.id) || [],
  }))
  const roleById = new Map(roles.map((r) => [r.id, r]))

  const assignedByUser = new Map<string, string[]>()
  const primarySalesmanByCustomer = new Map<string, string>()
  for (const a of assignRows as any[]) {
    const list = assignedByUser.get(a.salesman_user_id) || []
    list.push(a.customer_id)
    assignedByUser.set(a.salesman_user_id, list)
  }

  const users: AppUser[] = profileRows.map((u: any) => {
    const role = roleById.get(u.role_id)
    const assignedIds = assignedByUser.get(u.id) || []
    for (const cid of assignedIds) {
      if (!primarySalesmanByCustomer.has(cid)) primarySalesmanByCustomer.set(cid, u.full_name)
    }
    return {
      id: u.id,
      employeeId: u.employee_id ?? undefined,
      username: u.username ?? undefined,
      portalAccess: u.portal_access,
      assignedCustomerIds: assignedIds,
      canEditOwnDraftOrders: Boolean(u.can_edit_own_draft_orders),
      canDeleteOwnDraftOrders: Boolean(u.can_delete_own_draft_orders),
      canViewOutstanding: Boolean(u.can_view_outstanding),
      canApplyDiscount: Boolean(u.can_apply_discount),
      name: u.full_name,
      email: u.email,
      phone: u.phone ?? undefined,
      role: role?.name || 'Sales Executive',
      department: u.department || '',
      status: u.status,
      permissions: (role?.permissions || []).filter((p) => p.view).map((p) => p.module),
      lastActive: u.last_active_at ? formatTs(u.last_active_at) : undefined,
    }
  })
  const userNameById = new Map(users.map((u) => [u.id, u.name]))

  const productGroups: ProductGroup[] = groupRows.map((g: any) => ({
    id: g.id,
    code: g.code,
    name: g.name,
    description: g.description || '',
    status: g.status,
  }))
  const groupNameById = new Map(productGroups.map((g) => [g.id, g.name]))

  const productSubgroups: ProductSubgroup[] = subgroupRows.map((s: any) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    productGroupId: s.product_group_id,
    description: s.description || '',
    status: s.status,
  }))
  const subgroupNameById = new Map(productSubgroups.map((s) => [s.id, s.name]))

  const surgicalGuideProducts: SurgicalGuideProduct[] = sgpRows.map((s: any) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    hsnCode: s.hsn_code || '',
    gstRate: num(s.gst_rate, 12) as SurgicalGuideProduct['gstRate'],
    defaultAmount: num(s.default_amount),
    status: s.status,
    description: s.description ?? undefined,
  }))

  const warehouses: Warehouse[] = warehouseRows.map((w: any) => ({
    id: w.id,
    code: w.code,
    name: w.name,
    location: w.location || '',
    city: w.city || '',
    state: w.state || '',
    manager: w.manager_name || '',
    isDefault: Boolean(w.is_default),
  }))

  const bankAccounts: BankAccount[] = bankRows.map((b: any) => ({
    id: b.id,
    accountName: b.account_name,
    bankName: b.bank_name,
    accountNumber: b.account_number,
    ifscCode: b.ifsc_code,
    branchName: b.branch_name || '',
    accountType: b.account_type || 'Current',
    upiId: b.upi_id ?? undefined,
    isDefault: Boolean(b.is_default),
    status: b.status,
  }))

  const products: Product[] = productRows.map((p: any) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: (p.product_group_id && groupNameById.get(p.product_group_id)) || '',
    productGroupId: p.product_group_id ?? undefined,
    productSubgroup: (p.product_subgroup_id && subgroupNameById.get(p.product_subgroup_id)) || undefined,
    productSubgroupId: p.product_subgroup_id ?? undefined,
    brand: p.brand || '',
    hsnCode: p.hsn_code || '',
    gstRate: num(p.gst_rate, 12) as Product['gstRate'],
    uom: p.uom || 'PCS',
    purchasePrice: num(p.purchase_price),
    sellingPrice: num(p.selling_price),
    mrp: num(p.mrp),
    minStockLevel: num(p.min_stock_level),
    currentStock: num(p.current_stock),
    reservedStock: num(p.reserved_stock),
    batchTrackingEnabled: Boolean(p.batch_tracking_enabled),
    expiryTrackingEnabled: Boolean(p.expiry_tracking_enabled),
    status: p.status,
    description: p.description ?? undefined,
    defaultWarehouseId: p.default_warehouse_id || defaultWhId,
  }))

  const batches: ProductBatch[] = batchRows.map((b: any) => ({
    id: b.id,
    batchNumber: b.batch_number,
    productId: b.product_id,
    supplierId: b.supplier_id || '',
    warehouseId: b.warehouse_id,
    purchaseDate: b.purchase_date || '',
    mfgDate: b.mfg_date || '',
    expiryDate: b.expiry_date || '',
    qtyReceived: num(b.qty_received),
    qtyAvailable: num(b.qty_available),
    qtyReserved: num(b.qty_reserved),
    purchaseCost: num(b.purchase_cost),
  }))

  const customers: Customer[] = customerRows.map((c: any) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    type: c.type,
    gstin: c.gstin || '',
    contactPerson: c.contact_person || '',
    phone: c.phone || '',
    email: c.email || '',
    billingAddress: c.billing_address || '',
    shippingAddress: c.shipping_address || '',
    city: c.city || '',
    state: c.state || '',
    stateCode: (c.state_code || '27').trim(),
    creditLimit: num(c.credit_limit),
    creditDays: num(c.credit_days, 30),
    openingBalance: num(c.opening_balance),
    salesperson: primarySalesmanByCustomer.get(c.id),
    status: c.status,
  }))

  const suppliers: Supplier[] = supplierRows.map((s: any) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    gstin: s.gstin || '',
    contactPerson: s.contact_person || '',
    phone: s.phone || '',
    email: s.email || '',
    address: s.address || '',
    city: s.city || '',
    state: s.state || '',
    stateCode: (s.state_code || '27').trim(),
    paymentTerms: s.payment_terms || 'Net 30',
    openingBalance: num(s.opening_balance),
    categoryFocus: s.category_focus || '',
    status: s.status,
  }))

  // Invoices maps (for linking order/surgical guide invoice references)
  const invItemsByInv = new Map<string, LineItemBase[]>()
  for (const it of invoiceItemRows as any[]) {
    const arr = invItemsByInv.get(it.invoice_id) || []
    arr.push(mapLineItem(it))
    invItemsByInv.set(it.invoice_id, arr)
  }

  const invByOrderId = new Map<string, any>()
  const invBySgId = new Map<string, any>()
  const invNumberById = new Map<string, string>()

  const salesInvoices: SalesInvoice[] = invoiceRows.map((i: any) => {
    invNumberById.set(i.id, i.invoice_number)
    if (i.sales_order_id && i.status !== 'Cancelled') invByOrderId.set(i.sales_order_id, i)
    if (i.surgical_guide_order_id && i.status !== 'Cancelled') invBySgId.set(i.surgical_guide_order_id, i)
    return {
      id: i.id,
      invoiceNumber: i.invoice_number,
      invoiceDate: i.invoice_date,
      dueDate: i.due_date,
      customerId: i.customer_id,
      placeOfSupply: i.place_of_supply,
      placeOfSupplyCode: (i.place_of_supply_code || '27').trim(),
      paymentTerms: i.payment_terms || 'Net 30',
      sourceType: i.source_type,
      sourceId: i.sales_order_id || i.surgical_guide_order_id || undefined,
      sourceNumber: i.order_reference ?? undefined,
      orderReference: i.order_reference ?? undefined,
      dispatchReference: i.dispatch_reference ?? undefined,
      salesperson: (i.salesman_user_id && userNameById.get(i.salesman_user_id)) || '',
      includeGst: Boolean(i.include_gst ?? (num(i.cgst_total) + num(i.sgst_total) + num(i.igst_total) > 0)),
      items: invItemsByInv.get(i.id) || [],
      surgicalGuideDetails: i.surgical_guide_details ?? undefined,
      bankAccountId: i.bank_account_id ?? undefined,
      subtotal: num(i.subtotal),
      totalDiscount: num(i.total_discount),
      taxableAmount: num(i.taxable_amount),
      cgstTotal: num(i.cgst_total),
      sgstTotal: num(i.sgst_total),
      igstTotal: num(i.igst_total),
      roundOff: num(i.round_off),
      grandTotal: num(i.grand_total),
      paidAmount: num(i.paid_amount),
      status: i.status,
      notes: i.notes ?? undefined,
    }
  })

  const ordItemsByOrd = new Map<string, LineItemBase[]>()
  for (const it of orderItemRows as any[]) {
    const arr = ordItemsByOrd.get(it.order_id) || []
    arr.push(mapLineItem(it))
    ordItemsByOrd.set(it.order_id, arr)
  }

  const salesOrders: SalesOrder[] = orderRows.map((o: any) => {
    const linkedInv = invByOrderId.get(o.id)
    return {
      id: o.id,
      orderNumber: o.order_number,
      orderDate: o.order_date,
      expectedDeliveryDate: o.expected_delivery_date || o.order_date,
      customerId: o.customer_id,
      salesperson: (o.salesman_user_id && userNameById.get(o.salesman_user_id)) || '',
      salesmanUserId: o.salesman_user_id ?? undefined,
      status: o.status,
      includeGst: Boolean(o.include_gst ?? (num(o.cgst_total) + num(o.sgst_total) + num(o.igst_total) > 0)),
      items: ordItemsByOrd.get(o.id) || [],
      subtotal: num(o.subtotal),
      totalDiscount: num(o.total_discount),
      taxableAmount: num(o.taxable_amount),
      cgstTotal: num(o.cgst_total),
      sgstTotal: num(o.sgst_total),
      igstTotal: num(o.igst_total),
      roundOff: num(o.round_off),
      grandTotal: num(o.grand_total),
      stockReserved: Boolean(o.stock_reserved),
      deliveryChallanNumber: o.delivery_challan_number ?? undefined,
      dispatchDate: o.dispatch_date ?? undefined,
      approvedBy: o.approved_by ? userNameById.get(o.approved_by) : undefined,
      approvedAt: o.approved_at ? formatTs(o.approved_at) : undefined,
      invoiceId: linkedInv?.id,
      invoiceNumber: linkedInv?.invoice_number,
      lastEditedBy: o.last_edited_by ? userNameById.get(o.last_edited_by) : undefined,
      lastEditedAt: o.last_edited_at ? formatTs(o.last_edited_at) : undefined,
      notes: o.notes ?? undefined,
    }
  })

  const surgicalGuides: SurgicalGuideOrder[] = sgOrderRows.map((sg: any) => {
    const linkedInv = invBySgId.get(sg.id)
    const invStatus =
      linkedInv?.status === 'Paid'
        ? 'Paid'
        : linkedInv?.status === 'Partially Paid'
        ? 'Partially Paid'
        : linkedInv
        ? 'Unpaid'
        : undefined
    return {
      id: sg.id,
      guideNumber: sg.guide_number,
      orderDate: sg.order_date,
      expectedDate: sg.expected_date || sg.order_date,
      customerId: sg.customer_id,
      surgicalGuideProductId: sg.surgical_guide_product_id ?? undefined,
      productDescription: sg.product_description || undefined,
      hsnCode: sg.hsn_code || undefined,
      patientName: sg.patient_name || '',
      doctorName: sg.doctor_name || '',
      caseType: sg.case_type,
      archType: sg.arch_type,
      implantSystem: sg.implant_system || '',
      teethCount: num(sg.teeth_count, 1),
      scanReference: sg.scan_reference || '',
      amount: num(sg.amount),
      courierCharges: num(sg.courier_charges),
      gstRate: num(sg.gst_rate, 12) as SurgicalGuideOrder['gstRate'],
      includeGst: Boolean(sg.include_gst ?? (num(sg.cgst_total) + num(sg.sgst_total) + num(sg.igst_total) > 0)),
      taxableAmount: num(sg.taxable_amount),
      cgstTotal: num(sg.cgst_total),
      sgstTotal: num(sg.sgst_total),
      igstTotal: num(sg.igst_total),
      roundOff: num(sg.round_off),
      grandTotal: num(sg.grand_total),
      orderStatus: sg.order_status,
      invoiceId: linkedInv?.id,
      invoiceNumber: linkedInv?.invoice_number,
      invoiceStatus: invStatus,
      notes: sg.notes ?? undefined,
    }
  })

  const piItemsByPi = new Map<string, LineItemBase[]>()
  for (const it of purchaseItemRows as any[]) {
    const arr = piItemsByPi.get(it.purchase_invoice_id) || []
    arr.push(mapLineItem(it))
    piItemsByPi.set(it.purchase_invoice_id, arr)
  }
  const billNumberById = new Map<string, string>()

  const purchaseInvoices: PurchaseInvoice[] = purchaseRows.map((p: any) => {
    billNumberById.set(p.id, p.bill_number)
    return {
      id: p.id,
      billNumber: p.bill_number,
      supplierInvoiceNumber: p.supplier_invoice_number,
      billDate: p.bill_date,
      dueDate: p.due_date,
      supplierId: p.supplier_id,
      grnReference: p.grn_reference ?? undefined,
      items: piItemsByPi.get(p.id) || [],
      taxableAmount: num(p.taxable_amount),
      cgstTotal: num(p.cgst_total),
      sgstTotal: num(p.sgst_total),
      igstTotal: num(p.igst_total),
      grandTotal: num(p.grand_total),
      paidAmount: num(p.paid_amount),
      status: p.status,
      notes: p.notes ?? undefined,
    }
  })

  const cnItemsByCn = new Map<string, LineItemBase[]>()
  for (const it of cnItemRows as any[]) {
    const arr = cnItemsByCn.get(it.credit_note_id) || []
    arr.push(mapLineItem(it))
    cnItemsByCn.set(it.credit_note_id, arr)
  }
  const creditNotes: CreditNote[] = cnRows.map((c: any) => ({
    id: c.id,
    creditNoteNumber: c.credit_note_number,
    date: c.note_date,
    customerId: c.customer_id,
    invoiceId: c.sales_invoice_id ?? undefined,
    invoiceNumber: c.sales_invoice_id ? invNumberById.get(c.sales_invoice_id) : undefined,
    noteKind: c.note_kind,
    affectsInventory: Boolean(c.affects_inventory),
    items: cnItemsByCn.get(c.id) || undefined,
    reason: c.reason || '',
    taxableAmount: num(c.taxable_amount),
    cgstTotal: num(c.cgst_total),
    sgstTotal: num(c.sgst_total),
    igstTotal: num(c.igst_total),
    totalAmount: num(c.total_amount),
    adjustedAmount: num(c.adjusted_amount),
    status: c.status,
  }))

  const dnItemsByDn = new Map<string, LineItemBase[]>()
  for (const it of dnItemRows as any[]) {
    const arr = dnItemsByDn.get(it.debit_note_id) || []
    arr.push(mapLineItem(it))
    dnItemsByDn.set(it.debit_note_id, arr)
  }
  const debitNotes: DebitNote[] = dnRows.map((d: any) => ({
    id: d.id,
    debitNoteNumber: d.debit_note_number,
    date: d.note_date,
    vendorId: d.vendor_id,
    purchaseInvoiceId: d.purchase_invoice_id ?? undefined,
    purchaseBillNumber: d.purchase_invoice_id ? billNumberById.get(d.purchase_invoice_id) : undefined,
    noteKind: d.note_kind,
    affectsInventory: Boolean(d.affects_inventory),
    items: dnItemsByDn.get(d.id) || undefined,
    reason: d.reason || '',
    taxableAmount: num(d.taxable_amount),
    cgstTotal: num(d.cgst_total),
    sgstTotal: num(d.sgst_total),
    igstTotal: num(d.igst_total),
    totalAmount: num(d.total_amount),
    status: d.status,
  }))

  const receipts: ReceiptEntry[] = receiptRows.map((r: any) => ({
    id: r.id,
    receiptNumber: r.receipt_number,
    date: r.receipt_date,
    customerId: r.customer_id,
    paymentMode: r.payment_mode,
    accountName: r.account_name || '',
    bankAccountId: r.bank_account_id ?? undefined,
    amountReceived: num(r.amount_received),
    allocations: (receiptAllocRows as any[])
      .filter((a) => a.receipt_id === r.id)
      .map((a) => ({
        invoiceId: a.sales_invoice_id,
        invoiceNumber: invNumberById.get(a.sales_invoice_id) || '',
        allocatedAmount: num(a.allocated_amount),
      })),
    unallocatedAmount: num(r.unallocated_amount),
    transactionRef: r.transaction_ref || '',
    remarks: r.remarks ?? undefined,
  }))

  const supplierPayments: SupplierPaymentEntry[] = spRows.map((p: any) => ({
    id: p.id,
    voucherNumber: p.voucher_number,
    date: p.payment_date,
    supplierId: p.supplier_id,
    paymentMode: p.payment_mode,
    accountName: p.account_name || '',
    bankAccountId: p.bank_account_id ?? undefined,
    amountPaid: num(p.amount_paid),
    allocations: (spAllocRows as any[])
      .filter((a) => a.supplier_payment_id === p.id)
      .map((a) => ({
        purchaseInvoiceId: a.purchase_invoice_id,
        billNumber: billNumberById.get(a.purchase_invoice_id) || '',
        allocatedAmount: num(a.allocated_amount),
      })),
    unallocatedAmount: num(p.unallocated_amount),
    transactionRef: p.transaction_ref || '',
    remarks: p.remarks ?? undefined,
  }))

  const stockAdjustments: StockAdjustment[] = stockAdjRows.map((a: any) => ({
    id: a.id,
    adjustmentNumber: a.adjustment_number,
    date: a.adjustment_date,
    productId: a.product_id,
    batchId: a.batch_id ?? undefined,
    warehouseId: a.warehouse_id,
    adjustmentType: a.adjustment_type,
    quantity: num(a.quantity),
    reason: a.reason || '',
  }))

  const batchNumberById = new Map(batches.map((b) => [b.id, b.batchNumber]))
  const stockLedger: StockLedgerEntry[] = stockLedgerRows.map((l: any) => ({
    id: l.id,
    date: l.txn_date,
    productId: l.product_id,
    batchId: l.batch_id ?? undefined,
    batchNumber: l.batch_id ? batchNumberById.get(l.batch_id) : undefined,
    warehouseId: l.warehouse_id,
    type: l.txn_type,
    referenceNumber: l.reference_number,
    qtyIn: num(l.qty_in),
    qtyOut: num(l.qty_out),
    previousStock: num(l.previous_stock),
    updatedStock: num(l.updated_stock),
    runningBalance: num(l.updated_stock),
    unitCost: num(l.unit_cost),
    remarks: l.remarks ?? undefined,
  }))

  const auditTrail: AuditLogEntry[] = auditRows.map((a: any) => ({
    id: a.id,
    timestamp: formatTs(a.occurred_at),
    userId: a.user_id || '',
    userName: a.user_name || 'System',
    userRole: a.user_role_name || '',
    module: a.module,
    action: a.action,
    referenceNumber: a.reference_number || '',
    details: a.details || '',
  }))

  const rowsByFeed = new Map<string, ImportFeedRowSnapshot[]>()
  for (const r of feedItemRows as any[]) {
    const arr = rowsByFeed.get(r.feed_id) || []
    arr.push({
      rowNumber: r.row_number,
      status: r.status,
      reason: r.reason ?? undefined,
      summaryLabel: r.summary_label || '',
      raw: r.raw || {},
    })
    rowsByFeed.set(r.feed_id, arr)
  }

  const importFeeds: ImportFeedItem[] = feedRows.map((f: any) => {
    const rows = rowsByFeed.get(f.id) || []
    const okRows = rows.filter((r) => r.status === 'valid')
    const failRows = rows.filter((r) => r.status !== 'valid')
    return {
      id: f.id,
      importType: f.import_type,
      uploadedFileName: f.uploaded_file_name,
      uploadedBy: f.uploaded_by_name || (f.uploaded_by && userNameById.get(f.uploaded_by)) || 'Staff',
      uploadedAt: formatTs(f.created_at),
      totalRecords: num(f.total_records),
      successfulRecords: num(f.successful_records),
      failedRecords: num(f.failed_records),
      status: f.status,
      moduleKey: f.module_key,
      notes: f.notes ?? undefined,
      originalRows: rows.map((r) => r.raw),
      successfulRows: okRows,
      failedRows: failRows,
    }
  })

  const downloads: DownloadItem[] = downloadRows.map((d: any) => ({
    id: d.id,
    fileName: d.file_name,
    fileType: d.file_type,
    generatedAt: formatTs(d.created_at),
    generatedBy: d.generated_by_name || (d.generated_by && userNameById.get(d.generated_by)) || 'Staff',
    module: d.module,
    recordCount: d.record_count ?? undefined,
    downloadKind: d.download_kind,
    payload: d.storage_path || '',
  }))

  const notifications: AppNotification[] = notifRows.map((n: any) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    severity: n.severity,
    timestamp: formatTs(n.created_at),
    read: Boolean(n.is_read),
    route: n.route ?? undefined,
  }))

  return {
    ...createEmptyERPState(),
    products,
    productGroups,
    productSubgroups,
    surgicalGuideProducts,
    customers,
    suppliers,
    warehouses,
    batches,
    stockLedger,
    salesOrders,
    surgicalGuides,
    salesInvoices,
    creditNotes,
    debitNotes,
    purchaseInvoices,
    receipts,
    supplierPayments,
    stockAdjustments,
    companySettings: mapDbSettings(settingsRows[0] ?? null),
    bankAccounts,
    users,
    roles,
    auditTrail,
    importFeeds,
    downloads,
    notifications,
  }
}

export function isValidUuid(id?: string): boolean {
  return Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
}

export async function uploadPrivateFile(bucket: 'imports' | 'exports', path: string, content: Blob | string, contentType?: string) {
  const safePath = path
    .split('/')
    .map((segment) => sanitizeFilename(segment, 'file'))
    .join('/')
  const body = typeof content === 'string' ? new Blob([content], { type: contentType || 'text/plain' }) : content
  const { error } = await supabase.storage.from(bucket).upload(safePath, body, { upsert: true, contentType })
  if (error && import.meta.env.DEV) {
    console.warn(`[storage] upload ${bucket}/${safePath}:`, error.message)
  }
  return !error ? safePath : null
}

export interface DashboardSummary {
  total_sales: number
  invoice_count: number
  total_collected: number
  total_receivable: number
  total_purchases: number
  open_orders_count: number
  active_customers_count: number
  active_products_count: number
  low_stock_count: number
  inventory_value: number
}

/**
 * Fetches pre-aggregated dashboard KPIs in a single RLS-respecting RPC round-trip.
 */
export async function fetchDashboardSummary(
  fromDate?: string,
  toDate?: string
): Promise<DashboardSummary | null> {
  const { data, error } = await supabase.rpc('get_dashboard_summary', {
    p_from_date: fromDate || null,
    p_to_date: toDate || null,
  })
  if (error || !data) {
    if (import.meta.env.DEV && error) {
      console.warn('[supabase] get_dashboard_summary:', error.message)
    }
    return null
  }
  return data as DashboardSummary
}

export interface BulkImportResult {
  total: number
  succeeded: number
  failed: number
  errors: Array<{ row: number; sku: string; error: string }>
}

/**
 * Upserts products in chunked server-side transactions (200 rows per RPC call),
 * eliminating N+1 network round-trips while preserving stock ledger consistency.
 */
export async function bulkUpsertProductsWithStock(
  payloads: Array<Record<string, unknown>>,
  chunkSize = 200
): Promise<BulkImportResult> {
  const summary: BulkImportResult = { total: payloads.length, succeeded: 0, failed: 0, errors: [] }
  for (let i = 0; i < payloads.length; i += chunkSize) {
    const slice = payloads.slice(i, i + chunkSize)
    const { data, error } = await supabase.rpc('bulk_upsert_products_with_stock', {
      p_items: slice,
    })
    if (error) {
      summary.failed += slice.length
      summary.errors.push({ row: i + 1, sku: '', error: error.message })
      continue
    }
    const res = data as BulkImportResult | null
    if (res) {
      summary.succeeded += Number(res.succeeded || 0)
      summary.failed += Number(res.failed || 0)
      if (Array.isArray(res.errors)) {
        for (const err of res.errors) {
          summary.errors.push({
            row: i + Number(err.row || 0),
            sku: err.sku || '',
            error: err.error || 'Unknown error',
          })
        }
      }
    }
  }
  return summary
}

/**
 * Executes chunked PostgREST upserts so very large imports never exceed payload limits.
 */
export async function chunkedUpsert(
  table: string,
  rows: Array<Record<string, unknown>>,
  onConflict: string,
  chunkSize = 200
): Promise<void> {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize)
    const { error } = await supabase.from(table).upsert(slice, { onConflict })
    if (error) throw error
  }
}
