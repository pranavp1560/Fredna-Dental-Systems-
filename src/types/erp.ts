export type ProductCategory = string

export type GSTRate = 0 | 5 | 12 | 18 | 28

export type UnitOfMeasurement = 'PCS' | 'BOX' | 'SET' | 'KIT' | 'PACK' | 'ML' | 'GM' | 'TUBE'

export type ProductStatus = 'Active' | 'Inactive' | 'Discontinued'

export interface ProductGroup {
  id: string
  code: string
  name: string
  description: string
  status: 'Active' | 'Inactive'
}

export interface ProductSubgroup {
  id: string
  code: string
  name: string
  productGroupId: string
  description: string
  status: 'Active' | 'Inactive'
}

export interface SurgicalGuideProduct {
  id: string
  code: string
  name: string
  hsnCode: string
  gstRate: GSTRate
  defaultAmount: number
  status: 'Active' | 'Inactive'
  description?: string
}

export interface BankAccount {
  id: string
  accountName: string
  bankName: string
  accountNumber: string
  ifscCode: string
  branchName: string
  accountType: 'Current' | 'Savings' | 'OD / CC' | 'Collection'
  upiId?: string
  isDefault: boolean
  status: 'Active' | 'Inactive'
}

export interface Product {
  id: string
  sku: string
  name: string
  category: ProductCategory // Product Group name
  productGroupId?: string
  productSubgroup?: string
  productSubgroupId?: string
  brand: string
  hsnCode: string
  gstRate: GSTRate
  uom: UnitOfMeasurement
  purchasePrice: number
  sellingPrice: number
  mrp: number
  minStockLevel: number
  currentStock: number
  reservedStock: number
  batchTrackingEnabled: boolean
  expiryTrackingEnabled: boolean
  status: ProductStatus
  description?: string
  defaultWarehouseId: string
}

export type CustomerType =
  | 'Dental Clinic'
  | 'Dentist'
  | 'Hospital'
  | 'Dealer'
  | 'Distributor'
  | 'Retail Customer'

export interface Customer {
  id: string
  code: string
  name: string
  type: CustomerType
  gstin: string
  contactPerson: string
  phone: string
  email: string
  billingAddress: string
  shippingAddress: string
  city: string
  state: string
  stateCode: string
  creditLimit: number
  creditDays: number
  openingBalance: number
  priceListId?: string
  salesperson?: string
  status: 'Active' | 'Inactive'
}

export interface Supplier {
  id: string
  code: string
  name: string
  gstin: string
  contactPerson: string
  phone: string
  email: string
  address: string
  city: string
  state: string
  stateCode: string
  paymentTerms: string
  openingBalance: number
  categoryFocus: string
  status: 'Active' | 'Inactive'
}

export interface Warehouse {
  id: string
  code: string
  name: string
  location: string
  city: string
  state: string
  manager: string
  isDefault: boolean
}

export interface ProductBatch {
  id: string
  batchNumber: string
  productId: string
  supplierId: string
  warehouseId: string
  purchaseDate: string
  mfgDate: string
  expiryDate: string
  qtyReceived: number
  qtyAvailable: number
  qtyReserved: number
  purchaseCost: number
  grnNumber?: string
}

export type ExpiryStatus =
  | 'Expired'
  | 'Expiring in 30 Days'
  | 'Expiring in 60 Days'
  | 'Expiring in 90 Days'
  | 'Good Stock'
  | 'No Expiry'

export type StockTransactionType =
  | 'Opening Stock'
  | 'Purchase'
  | 'Purchase Edit'
  | 'Purchase Reversal'
  | 'Purchase Receipt'
  | 'Sales Dispatch'
  | 'Sales Invoice'
  | 'Sales Return'
  | 'Credit Note Return'
  | 'Purchase Return'
  | 'Debit Note Return'
  | 'Stock Adjustment'
  | 'Stock Transfer'
  | 'Damage / Expiry Write-Off'

export interface StockLedgerEntry {
  id: string
  date: string
  productId: string
  batchId?: string
  batchNumber?: string
  warehouseId: string
  type: StockTransactionType
  referenceNumber: string
  qtyIn: number
  qtyOut: number
  previousStock: number
  updatedStock: number
  runningBalance: number
  unitCost: number
  remarks?: string
}

export interface LineItemBase {
  id: string
  productId: string
  sku: string
  productName: string
  hsnCode: string
  uom: UnitOfMeasurement
  qty: number
  rate: number
  discountPercent: number
  gstRate: GSTRate
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  totalAmount: number
  batchId?: string
  batchNumber?: string
}

export type SalesOrderStatus = 'Draft' | 'Approved' | 'Invoiced' | 'Cancelled'

export interface SalesOrder {
  id: string
  orderNumber: string
  orderDate: string
  expectedDeliveryDate: string
  customerId: string
  salesperson: string
  salesmanUserId?: string
  status: SalesOrderStatus
  includeGst?: boolean
  items: LineItemBase[]
  subtotal: number
  totalDiscount: number
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  roundOff: number
  grandTotal: number
  stockReserved: boolean
  deliveryChallanNumber?: string
  dispatchDate?: string
  approvedBy?: string
  approvedAt?: string
  invoiceId?: string
  invoiceNumber?: string
  lastEditedBy?: string
  lastEditedAt?: string
  notes?: string
}

export type SurgicalGuideStatus = 'Draft' | 'Approved' | 'Invoiced'

export interface SurgicalGuideOrder {
  id: string
  guideNumber: string
  orderDate: string
  expectedDate: string
  customerId: string
  surgicalGuideProductId?: string
  productDescription?: string
  hsnCode?: string
  patientName: string
  doctorName: string
  caseType: 'Single Implant Guide' | 'Multiple Implant Guide' | 'Full Arch Bone-Supported' | 'Sinus / Pterygoid Guide' | 'Tooth-Supported Guide'
  archType: 'Maxilla (Upper)' | 'Mandible (Lower)' | 'Dual Arch'
  implantSystem: string
  teethCount: number
  scanReference: string
  amount: number
  courierCharges: number
  gstRate: GSTRate
  includeGst?: boolean
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  roundOff: number
  grandTotal: number
  orderStatus: SurgicalGuideStatus
  invoiceId?: string
  invoiceNumber?: string
  invoiceStatus?: 'Paid' | 'Partially Paid' | 'Unpaid'
  notes?: string
}

export interface Quotation {
  id: string
  quoteNumber: string
  quoteDate: string
  validUntil: string
  customerId: string
  salesperson: string
  status: 'Draft' | 'Sent' | 'Accepted' | 'Converted' | 'Expired'
  items: LineItemBase[]
  subtotal: number
  totalDiscount: number
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  roundOff: number
  grandTotal: number
  convertedOrderId?: string
  notes?: string
}

export type InvoicePaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid' | 'Overdue' | 'Cancelled'

export interface SalesInvoice {
  id: string
  invoiceNumber: string
  invoiceDate: string
  dueDate: string
  customerId: string
  placeOfSupply: string
  placeOfSupplyCode: string
  paymentTerms: string
  sourceType?: 'Order' | 'Surgical Guide' | 'Direct'
  sourceId?: string
  sourceNumber?: string
  orderReference?: string
  dispatchReference?: string
  salesperson: string
  includeGst?: boolean
  items: LineItemBase[]
  surgicalGuideDetails?: {
    patientName: string
    doctorName: string
    caseType: string
    archType: string
    implantSystem: string
    teethCount: number
    scanReference: string
    productDescription?: string
    hsnCode?: string
    baseAmount?: number
    courierCharges?: number
    gstRate?: number
    includeGst?: boolean
  }
  bankAccountId?: string
  subtotal: number
  totalDiscount: number
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  roundOff: number
  grandTotal: number
  paidAmount: number
  status: InvoicePaymentStatus
  notes?: string
}

export interface SalesReturn {
  id: string
  returnNumber: string
  returnDate: string
  originalInvoiceId: string
  originalInvoiceNumber: string
  customerId: string
  reason: string
  condition: 'Resalable' | 'Damaged' | 'Expired'
  items: Array<LineItemBase & { returnReason?: string; resalable: boolean }>
  taxableAmount: number
  gstTotal: number
  totalAmount: number
  creditNoteId?: string
  creditNoteNumber?: string
}

export interface CreditNote {
  id: string
  creditNoteNumber: string
  date: string
  customerId: string
  invoiceId?: string
  invoiceNumber?: string
  salesReturnId?: string
  noteKind: 'Goods Return' | 'Financial Adjustment'
  affectsInventory: boolean
  items?: LineItemBase[]
  reason: string
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  totalAmount: number
  adjustedAmount: number
  status: 'Open' | 'Adjusted' | 'Cancelled'
}

export interface DebitNote {
  id: string
  debitNoteNumber: string
  date: string
  vendorId: string
  purchaseInvoiceId?: string
  purchaseBillNumber?: string
  noteKind: 'Goods Return' | 'Financial Adjustment'
  affectsInventory: boolean
  items?: LineItemBase[]
  reason: string
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  totalAmount: number
  status: 'Open' | 'Adjusted' | 'Cancelled'
}

export type PurchaseOrderStatus = 'Draft' | 'Sent' | 'Partial Receipt' | 'Received' | 'Cancelled'

export interface PurchaseOrder {
  id: string
  poNumber: string
  poDate: string
  expectedDate: string
  supplierId: string
  warehouseId: string
  status: PurchaseOrderStatus
  items: Array<LineItemBase & { receivedQty: number }>
  subtotal: number
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  grandTotal: number
  notes?: string
}

export interface GoodsReceiptNote {
  id: string
  grnNumber: string
  grnDate: string
  poId?: string
  poNumber?: string
  supplierId: string
  warehouseId: string
  supplierChallanNo: string
  items: Array<{
    productId: string
    sku: string
    productName: string
    qtyReceived: number
    batchNumber: string
    mfgDate: string
    expiryDate: string
    purchaseCost: number
    gstRate: GSTRate
  }>
  totalValue: number
  remarks?: string
}

export interface PurchaseInvoice {
  id: string
  billNumber: string
  supplierInvoiceNumber: string
  billDate: string
  dueDate: string
  supplierId: string
  grnReference?: string
  items: LineItemBase[]
  taxableAmount: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  grandTotal: number
  paidAmount: number
  status: 'Paid' | 'Partially Paid' | 'Unpaid' | 'Overdue' | 'Reversed'
  notes?: string
}

export interface PurchaseReturn {
  id: string
  debitNoteNumber: string
  date: string
  purchaseInvoiceId: string
  supplierInvoiceNumber: string
  supplierId: string
  reason: string
  items: LineItemBase[]
  taxableAmount: number
  gstTotal: number
  totalAmount: number
}

export type PaymentMode = 'Cash' | 'Bank Transfer' | 'UPI' | 'Cheque' | 'Card'

export interface PaymentAllocation {
  invoiceId: string
  invoiceNumber: string
  allocatedAmount: number
}

export interface ReceiptEntry {
  id: string
  receiptNumber: string
  date: string
  customerId: string
  paymentMode: PaymentMode
  accountName: string
  bankAccountId?: string
  amountReceived: number
  allocations: PaymentAllocation[]
  unallocatedAmount: number
  transactionRef: string
  remarks?: string
}

export interface SupplierPaymentEntry {
  id: string
  voucherNumber: string
  date: string
  supplierId: string
  paymentMode: PaymentMode
  accountName: string
  bankAccountId?: string
  amountPaid: number
  allocations: Array<{ purchaseInvoiceId: string; billNumber: string; allocatedAmount: number }>
  unallocatedAmount: number
  transactionRef: string
  remarks?: string
}

export interface StockAdjustment {
  id: string
  adjustmentNumber: string
  date: string
  productId: string
  batchId?: string
  batchNumber?: string
  warehouseId: string
  adjustmentType: 'Increase' | 'Decrease' | 'Damage / Expiry Write-Off'
  quantity: number
  reason: string
}

export interface StockTransfer {
  id: string
  transferNumber: string
  date: string
  productId: string
  batchId?: string
  batchNumber?: string
  fromWarehouseId: string
  toWarehouseId: string
  quantity: number
  status: 'Completed' | 'In Transit'
  remarks?: string
}

export interface PriceList {
  id: string
  name: string
  customerSegment: CustomerType | 'All'
  discountPercent: number
  minOrderAmount?: number
  effectiveFrom: string
  status: 'Active' | 'Inactive'
  description: string
}

export interface ExpenseVoucher {
  id: string
  voucherNumber: string
  date: string
  ledgerName: string
  category: 'Operating Expense' | 'Fixed Asset' | 'Bank Charge' | 'Salary & Admin' | 'Logistics'
  paymentMode: PaymentMode
  amount: number
  narration: string
}

export interface CompanySettings {
  companyName: string
  tagline: string
  branchName: string
  gstin: string
  pan: string
  drugLicenseNo: string
  address: string
  city: string
  state: string
  stateCode: string
  pincode: string
  phone: string
  email: string
  website: string
  bankName: string
  bankAccountNo: string
  ifscCode: string
  bankBranch: string
  upiId: string
  invoicePrefix: string
  orderPrefix: string
  surgicalGuidePrefix: string
  purchasePrefix: string
  creditNotePrefix: string
  debitNotePrefix: string
  quotePrefix: string
  poPrefix: string
  receiptPrefix: string
  defaultTerms: string
  financialYearStart: string
  financialYearEnd: string
  activeBranchId: string
  defaultGstRate: GSTRate
  defaultUom: UnitOfMeasurement
  allowNegativeStock: boolean
  requireApprovalBeforeInvoice: boolean
  autoDownloadImportErrors: boolean
  auditTrailEnabled: boolean
}

export type ModuleKey =
  | 'dashboard'
  | 'orders'
  | 'invoices'
  | 'surgicalGuides'
  | 'purchases'
  | 'creditNotes'
  | 'debitNotes'
  | 'products'
  | 'stockMovement'
  | 'customers'
  | 'vendors'
  | 'productGroups'
  | 'productSubgroups'
  | 'surgicalGuideProducts'
  | 'reports'
  | 'tally'
  | 'userRoles'
  | 'userManagement'
  | 'settings'
  | 'importFeeds'
  | 'downloads'

export type PermissionAction =
  | 'view'
  | 'add'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'import'
  | 'export'
  | 'print'
  | 'bulkPrint'
  | 'generateInvoice'
  | 'special'

export interface RoleModulePermission {
  module: ModuleKey
  label: string
  specialLabel?: string
  view: boolean
  add: boolean
  edit: boolean
  delete: boolean
  approve: boolean
  import: boolean
  export: boolean
  print: boolean
  bulkPrint: boolean
  generateInvoice: boolean
  special: boolean
}

export interface RoleDefinition {
  id: string
  name: string
  description: string
  isMainAdmin?: boolean
  isSystem?: boolean
  color: 'navy' | 'blue' | 'emerald' | 'purple' | 'orange'
  permissions: RoleModulePermission[]
}

export type PortalAccess = 'erp' | 'salesman' | 'both'

export interface AuthSession {
  authenticated: boolean
  portal: 'erp' | 'salesman' | null
  userId: string | null
}

export interface AppUser {
  id: string
  employeeId?: string
  username?: string
  password?: string
  portalAccess?: PortalAccess
  assignedCustomerIds?: string[]
  canEditOwnDraftOrders?: boolean
  canDeleteOwnDraftOrders?: boolean
  canViewOutstanding?: boolean
  canApplyDiscount?: boolean
  name: string
  email: string
  phone?: string
  role: string
  department: string
  status: 'Active' | 'Inactive'
  permissions: string[]
  lastActive?: string
}

export interface AuditLogEntry {
  id: string
  timestamp: string
  userId: string
  userName: string
  userRole: string
  module: string
  action: string
  referenceNumber: string
  details: string
}

export interface DownloadItem {
  id: string
  fileName: string
  fileType:
    | 'Invoice PDF'
    | 'Bulk Invoice PDF'
    | 'Excel Export'
    | 'CSV Export'
    | 'Tally XML'
    | 'Report'
    | 'Import Error Report'
  generatedAt: string
  generatedBy: string
  module: string
  recordCount?: number
  downloadKind: 'invoice-pdf' | 'bulk-invoice-pdf' | 'text' | 'excel-json'
  payload: string
}

export type ImportType =
  | 'Orders'
  | 'Purchases'
  | 'Credit Notes'
  | 'Debit Notes'
  | 'Products'
  | 'Customers'
  | 'Vendors'
  | 'Product Groups'
  | 'Product Subgroups'
  | 'Surgical Guides'
  | 'Surgical Guide Products'

export type ImportFeedStatus =
  | 'Pending'
  | 'Processing'
  | 'Completed'
  | 'Completed with Errors'
  | 'Failed'

export interface ImportFeedRowSnapshot {
  rowNumber: number
  status: 'valid' | 'duplicate' | 'invalid'
  reason?: string
  summaryLabel: string
  raw: Record<string, unknown>
}

export interface ImportFeedItem {
  id: string
  importType: ImportType
  uploadedFileName: string
  uploadedBy: string
  uploadedAt: string
  totalRecords: number
  successfulRecords: number
  failedRecords: number
  status: ImportFeedStatus
  moduleKey: ModuleKey
  notes?: string
  originalRows: Array<Record<string, unknown>>
  successfulRows: ImportFeedRowSnapshot[]
  failedRows: ImportFeedRowSnapshot[]
}

export interface AppNotification {
  id: string
  title: string
  message: string
  severity: 'info' | 'warning' | 'danger' | 'success'
  timestamp: string
  read: boolean
  route?: string
}

export interface ERPState {
  products: Product[]
  productGroups: ProductGroup[]
  productSubgroups: ProductSubgroup[]
  surgicalGuideProducts: SurgicalGuideProduct[]
  customers: Customer[]
  suppliers: Supplier[]
  warehouses: Warehouse[]
  batches: ProductBatch[]
  stockLedger: StockLedgerEntry[]
  salesOrders: SalesOrder[]
  surgicalGuides: SurgicalGuideOrder[]
  quotations: Quotation[]
  salesInvoices: SalesInvoice[]
  salesReturns: SalesReturn[]
  creditNotes: CreditNote[]
  debitNotes: DebitNote[]
  purchaseOrders: PurchaseOrder[]
  grns: GoodsReceiptNote[]
  purchaseInvoices: PurchaseInvoice[]
  purchaseReturns: PurchaseReturn[]
  receipts: ReceiptEntry[]
  supplierPayments: SupplierPaymentEntry[]
  stockAdjustments: StockAdjustment[]
  stockTransfers: StockTransfer[]
  priceLists: PriceList[]
  channelPriceOverrides: Record<string, Record<string, number>>
  expenses: ExpenseVoucher[]
  companySettings: CompanySettings
  bankAccounts: BankAccount[]
  users: AppUser[]
  roles: RoleDefinition[]
  activeUserId: string
  authSession: AuthSession
  auditTrail: AuditLogEntry[]
  importFeeds: ImportFeedItem[]
  downloads: DownloadItem[]
  notifications: AppNotification[]
}
