import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type {
  AppUser,
  AuthSession,
  BankAccount,
  CompanySettings,
  CreditNote,
  Customer,
  DebitNote,
  DownloadItem,
  ERPState,
  GSTRate,
  GoodsReceiptNote,
  ImportFeedItem,
  ImportFeedStatus,
  InvoicePaymentStatus,
  LineItemBase,
  ModuleKey,
  PaymentAllocation,
  PaymentMode,
  PermissionAction,
  PriceList,
  Product,
  ProductGroup,
  ProductSubgroup,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  ReceiptEntry,
  RoleDefinition,
  SalesInvoice,
  SalesOrder,
  SalesOrderStatus,
  SalesReturn,
  StockAdjustment,
  StockTransfer,
  Supplier,
  SupplierPaymentEntry,
  SurgicalGuideOrder,
  SurgicalGuideProduct,
  UnitOfMeasurement,
  Warehouse,
} from '@/types/erp'
import { generateUniqueCode5, normalizeLookupKey } from '@/lib/catalog-codes'
import type { BulkProgressState } from '@/components/shared/BulkProgressOverlay'

export interface CatalogProductImportRow {
  sku: string
  name: string
  groupName: string
  groupCode: string
  subgroupName: string
  subgroupCode: string
  brand: string
  hsnCode: string
  gstRate: GSTRate
  uom: UnitOfMeasurement
  purchasePrice: number
  sellingPrice: number
  mrp: number
  minStockLevel: number
  currentStock: number
  description?: string
  isNewGroup?: boolean
  isNewSubgroup?: boolean
}
import {
  checkRateLimit,
  recordRateLimitFailure,
  resetRateLimit,
  validateEmail,
  validatePassword,
} from '@/lib/security'
import { supabase } from '@/lib/supabase'
import {
  fetchAuthenticatedProfile,
  formatAuthError,
  getSavedPortalHint,
  isErpEligible,
  isSalesmanEligible,
  setSavedPortalHint,
  type PortalType,
} from '@/lib/auth'
import {
  bulkUpsertProductsWithStock,
  chunkedUpsert,
  createEmptyERPState,
  isValidUuid,
  loadERPDataFromSupabase,
  uploadPrivateFile,
} from '@/lib/db-service'
import { calculateDocumentTotals, round2 } from '@/lib/erp-engine'
import { addDaysISO, toISODate } from '@/lib/formatters'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  type: 'success' | 'error' | 'info' | 'warning'
}

interface ERPContextValue {
  state: ERPState
  toasts: ToastMessage[]
  activeUser: AppUser
  activeRole: RoleDefinition
  isMainAdmin: boolean
  authSession: AuthSession
  authLoading: boolean
  dataLoading: boolean
  authRecoveryMode: boolean
  clearAuthRecoveryMode: () => void
  refreshData: () => Promise<void>
  loginERP: (email: string, password: string) => Promise<{ ok: boolean; message: string; user?: AppUser }>
  loginSalesman: (email: string, password: string) => Promise<{ ok: boolean; message: string; user?: AppUser }>
  logout: () => Promise<void>
  requestPasswordReset: (email: string, portal: PortalType) => Promise<{ ok: boolean; message: string }>
  completePasswordReset: (newPassword: string) => Promise<{ ok: boolean; message: string }>
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message: string }>
  resetUserPassword: (userId: string, newPassword: string) => Promise<{ ok: boolean; message: string }>
  getScopedSalesmanCustomers: (user?: AppUser) => Customer[]
  getScopedSalesmanOrders: (user?: AppUser) => SalesOrder[]
  can: (module: ModuleKey, action: PermissionAction) => boolean
  logAudit: (module: string, action: string, referenceNumber: string, details: string) => void
  recordDownload: (entry: Omit<DownloadItem, 'id' | 'generatedAt' | 'generatedBy'>) => DownloadItem
  notify: (title: string, description?: string, type?: ToastMessage['type']) => void
  dismissToast: (id: string) => void
  bulkProgress: BulkProgressState | null
  setBulkProgress: React.Dispatch<React.SetStateAction<BulkProgressState | null>>

  // Products & Masters
  addProduct: (product: Omit<Product, 'id'>) => Product
  updateProduct: (product: Product) => void
  importProducts: (products: Array<Omit<Product, 'id'>>) => number
  importCatalogProducts: (rows: CatalogProductImportRow[]) => Promise<number>
  addProductGroup: (group: Omit<ProductGroup, 'id'>) => ProductGroup
  updateProductGroup: (group: ProductGroup) => void
  importProductGroups: (groups: Array<Omit<ProductGroup, 'id'>>) => number
  addProductSubgroup: (subgroup: Omit<ProductSubgroup, 'id'>) => ProductSubgroup
  updateProductSubgroup: (subgroup: ProductSubgroup) => void
  importProductSubgroups: (subgroups: Array<Omit<ProductSubgroup, 'id'>>) => number
  addCustomer: (customer: Omit<Customer, 'id'>) => Customer
  updateCustomer: (customer: Customer) => void
  importCustomers: (customers: Array<Omit<Customer, 'id'>>) => number
  addSupplier: (supplier: Omit<Supplier, 'id'>) => Supplier
  updateSupplier: (supplier: Supplier) => void
  importSuppliers: (suppliers: Array<Omit<Supplier, 'id'>>) => number
  addWarehouse: (warehouse: Omit<Warehouse, 'id'>) => Warehouse

  // Quotations & Sales Orders
  createQuotation: (payload: {
    customerId: string
    quoteDate: string
    validUntil: string
    salesperson: string
    items: LineItemBase[]
    notes?: string
  }) => Quotation
  convertQuotationToOrder: (quoteId: string) => SalesOrder | null
  createSalesOrder: (payload: {
    customerId: string
    orderDate: string
    expectedDeliveryDate: string
    salesperson: string
    items: LineItemBase[]
    status?: SalesOrderStatus
    includeGst?: boolean
    notes?: string
  }) => SalesOrder | null
  deleteDraftSalesOrder: (orderId: string) => { ok: boolean; message: string }
  updateSalesOrder: (
    orderId: string,
    patch: {
      customerId: string
      orderDate: string
      expectedDeliveryDate: string
      salesperson: string
      items: LineItemBase[]
      includeGst?: boolean
      notes?: string
      adjustmentReason?: string
    }
  ) => { ok: boolean; message: string }
  approveSalesOrder: (orderId: string) => { ok: boolean; message: string }
  importSalesOrders: (
    rows: Array<{
      customerId: string
      orderDate: string
      expectedDeliveryDate: string
      salesperson: string
      items: LineItemBase[]
      notes?: string
    }>,
    onFailedItems?: (failed: Array<any>) => void
  ) => Promise<number>
  reserveOrderStock: (orderId: string) => void
  dispatchSalesOrder: (
    orderId: string,
    batchAllocations?: Record<string, { batchId: string; batchNumber: string }>
  ) => { ok: boolean; message: string }
  convertOrderToInvoice: (orderId: string) => SalesInvoice | null
  cancelSalesOrder: (orderId: string) => void
  bulkUpdateOrderStatus: (orderIds: string[], status: SalesOrderStatus) => void

  // Surgical Guide Module
  addSurgicalGuideProduct: (sgp: Omit<SurgicalGuideProduct, 'id'>) => SurgicalGuideProduct
  updateSurgicalGuideProduct: (sgp: SurgicalGuideProduct) => void
  importSurgicalGuideProducts: (rows: Array<Omit<SurgicalGuideProduct, 'id'>>) => number
  createSurgicalGuide: (
    payload: Omit<
      SurgicalGuideOrder,
      'id' | 'guideNumber' | 'taxableAmount' | 'cgstTotal' | 'sgstTotal' | 'igstTotal' | 'roundOff' | 'grandTotal' | 'orderStatus'
    > & { orderStatus?: SurgicalGuideOrder['orderStatus'] }
  ) => SurgicalGuideOrder
  updateSurgicalGuide: (guide: SurgicalGuideOrder, adjustmentReason?: string) => { ok: boolean; message: string }
  approveSurgicalGuide: (guideId: string) => { ok: boolean; message: string }
  convertSurgicalGuideToInvoice: (guideId: string) => SalesInvoice | null
  bulkUpdateSurgicalGuideStatus: (guideIds: string[], status: SurgicalGuideOrder['orderStatus']) => void
  importSurgicalGuides: (
    rows: Array<
      Omit<
        SurgicalGuideOrder,
        'id' | 'guideNumber' | 'taxableAmount' | 'cgstTotal' | 'sgstTotal' | 'igstTotal' | 'roundOff' | 'grandTotal' | 'orderStatus'
      >
    >,
    onFailedItems?: (failed: Array<any>) => void
  ) => Promise<number>

  // Sales Invoices
  createSalesInvoice: (payload: {
    customerId: string
    invoiceDate: string
    dueDate: string
    paymentTerms: string
    placeOfSupply: string
    placeOfSupplyCode: string
    salesperson: string
    sourceType?: 'Order' | 'Surgical Guide' | 'Direct'
    sourceId?: string
    sourceNumber?: string
    orderReference?: string
    dispatchReference?: string
    items: LineItemBase[]
    surgicalGuideDetails?: SalesInvoice['surgicalGuideDetails']
    overrideTotals?: {
      subtotal: number
      totalDiscount: number
      taxableAmount: number
      cgstTotal: number
      sgstTotal: number
      igstTotal: number
      roundOff: number
      grandTotal: number
    }
    notes?: string
    deductStock?: boolean
  }) => SalesInvoice
  duplicateSalesInvoice: (invoiceId: string) => SalesInvoice | null
  cancelSalesInvoice: (invoiceId: string) => void
  bulkUpdateInvoiceStatus: (invoiceIds: string[], status: InvoicePaymentStatus) => void

  // Receipts & Payments
  recordCustomerReceipt: (payload: {
    customerId: string
    date: string
    paymentMode: PaymentMode
    accountName: string
    bankAccountId?: string
    amountReceived: number
    allocations: PaymentAllocation[]
    transactionRef: string
    remarks?: string
  }) => ReceiptEntry
  recordSupplierPayment: (payload: {
    supplierId: string
    date: string
    paymentMode: PaymentMode
    accountName: string
    bankAccountId?: string
    amountPaid: number
    allocations: Array<{ purchaseInvoiceId: string; billNumber: string; allocatedAmount: number }>
    transactionRef: string
    remarks?: string
  }) => SupplierPaymentEntry

  // Credit & Debit Notes
  createCreditNote: (payload: {
    date: string
    customerId: string
    invoiceId?: string
    invoiceNumber?: string
    noteKind: 'Goods Return' | 'Financial Adjustment'
    affectsInventory: boolean
    items?: LineItemBase[]
    taxableAmount: number
    cgstTotal: number
    sgstTotal: number
    igstTotal: number
    totalAmount: number
    reason: string
  }) => CreditNote
  importCreditNotes: (
    rows: Array<{
      date: string
      customerId: string
      invoiceId?: string
      invoiceNumber?: string
      noteKind: 'Goods Return' | 'Financial Adjustment'
      affectsInventory: boolean
      items?: LineItemBase[]
      taxableAmount: number
      cgstTotal: number
      sgstTotal: number
      igstTotal: number
      totalAmount: number
      reason: string
    }>,
    onFailedItems?: (failed: Array<any>) => void
  ) => Promise<number>
  createDebitNote: (payload: {
    date: string
    vendorId: string
    purchaseInvoiceId?: string
    purchaseBillNumber?: string
    noteKind: 'Goods Return' | 'Financial Adjustment'
    affectsInventory: boolean
    items?: LineItemBase[]
    taxableAmount: number
    cgstTotal: number
    sgstTotal: number
    igstTotal: number
    totalAmount: number
    reason: string
  }) => DebitNote
  importDebitNotes: (
    rows: Array<{
      date: string
      vendorId: string
      purchaseInvoiceId?: string
      purchaseBillNumber?: string
      noteKind: 'Goods Return' | 'Financial Adjustment'
      affectsInventory: boolean
      items?: LineItemBase[]
      taxableAmount: number
      cgstTotal: number
      sgstTotal: number
      igstTotal: number
      totalAmount: number
      reason: string
    }>,
    onFailedItems?: (failed: Array<any>) => void
  ) => Promise<number>

  recordSalesReturn: (payload: {
    originalInvoiceId: string
    returnDate: string
    reason: string
    condition: 'Resalable' | 'Damaged' | 'Expired'
    items: Array<LineItemBase & { resalable: boolean }>
  }) => SalesReturn

  // Purchases
  createPurchaseOrder: (payload: {
    supplierId: string
    warehouseId: string
    poDate: string
    expectedDate: string
    items: LineItemBase[]
    notes?: string
  }) => PurchaseOrder
  recordGoodsReceipt: (payload: {
    poId?: string
    supplierId: string
    warehouseId: string
    grnDate: string
    supplierChallanNo: string
    items: GoodsReceiptNote['items']
    remarks?: string
  }) => GoodsReceiptNote
  createPurchaseInvoice: (payload: {
    supplierId: string
    supplierInvoiceNumber: string
    billDate: string
    dueDate: string
    grnReference?: string
    items: LineItemBase[]
    notes?: string
    skipStockUpdate?: boolean
  }) => PurchaseInvoice
  updatePurchaseInvoice: (
    purchaseId: string,
    patch: {
      supplierId: string
      supplierInvoiceNumber: string
      billDate: string
      dueDate: string
      items: LineItemBase[]
      notes?: string
    }
  ) => { ok: boolean; message: string }
  reversePurchaseInvoice: (purchaseId: string) => { ok: boolean; message: string }
  bulkUpdatePurchaseStatus: (purchaseIds: string[], status: PurchaseInvoice['status']) => void
  bulkUpdateCreditNoteStatus: (creditNoteIds: string[], status: CreditNote['status']) => void
  bulkUpdateDebitNoteStatus: (debitNoteIds: string[], status: DebitNote['status']) => void
  importPurchases: (
    rows: Array<{
      supplierId: string
      supplierInvoiceNumber: string
      billDate: string
      dueDate: string
      items: LineItemBase[]
      notes?: string
    }>,
    onFailedItems?: (failed: Array<any>) => void
  ) => Promise<number>
  recordPurchaseReturn: (payload: {
    purchaseInvoiceId: string
    date: string
    reason: string
    items: LineItemBase[]
  }) => PurchaseReturn

  // Inventory
  createStockAdjustment: (payload: Omit<StockAdjustment, 'id' | 'adjustmentNumber'>) => StockAdjustment
  createStockTransfer: (payload: Omit<StockTransfer, 'id' | 'transferNumber' | 'status'>) => {
    ok: boolean
    message: string
  }

  // Admin: Users & Roles
  addUser: (user: Omit<AppUser, 'id'>) => AppUser | null
  updateUser: (user: AppUser) => void
  addRole: (role: Omit<RoleDefinition, 'id'>) => RoleDefinition
  updateRole: (role: RoleDefinition) => void
  addPriceList: (priceList: Omit<PriceList, 'id'>) => PriceList
  updatePriceList: (priceList: PriceList) => void
  setChannelPriceOverride: (priceListId: string, productId: string, rate: number) => void
  clearChannelPriceOverride: (priceListId: string, productId: string) => void

  // Bank Accounts & Import Feeds
  addBankAccount: (account: Omit<BankAccount, 'id'>) => BankAccount
  updateBankAccount: (account: BankAccount) => void
  toggleBankAccountStatus: (bankId: string) => void
  setDefaultBankAccount: (bankId: string) => void
  createImportFeed: (feed: Omit<ImportFeedItem, 'id' | 'uploadedAt' | 'uploadedBy'>) => ImportFeedItem
  updateImportFeedStatus: (
    id: string,
    patch: { status: ImportFeedStatus; successfulRecords?: number; failedRecords?: number; notes?: string }
  ) => void

  // Settings & Notifications
  updateCompanySettings: (patch: Partial<CompanySettings>) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  resetDemoData: () => void
}

const ERPContext = createContext<ERPContextValue | null>(null)

function nowTimestamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${toISODate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function serializeItemsForRpc(items: LineItemBase[]) {
  return items.map((it) => ({
    product_id: it.productId,
    batch_id: it.batchId || null,
    batch_number: it.batchNumber || null,
    qty: it.qty,
    rate: it.rate,
    discount_percent: it.discountPercent,
  }))
}

export function ERPProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ERPState>(createEmptyERPState)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [bulkProgress, setBulkProgress] = useState<BulkProgressState | null>(null)

  // Warn before accidental reload/close while a bulk operation or import is in flight
  useEffect(() => {
    if (!bulkProgress) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [bulkProgress])
  const [authUser, setAuthUser] = useState<AppUser | null>(null)
  const [authRole, setAuthRole] = useState<RoleDefinition | null>(null)
  const [authSession, setAuthSession] = useState<AuthSession>({
    authenticated: false,
    portal: null,
    userId: null,
  })
  const [authLoading, setAuthLoading] = useState<boolean>(true)
  const [dataLoading, setDataLoading] = useState<boolean>(false)
  const [authRecoveryMode, setAuthRecoveryMode] = useState<boolean>(false)

  const notify = useCallback((title: string, description?: string, type: ToastMessage['type'] = 'success') => {
    const id = `T-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev, { id, title, description, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4500)
  }, [])

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  const refreshData = useCallback(async () => {
    setDataLoading(true)
    try {
      const liveState = await loadERPDataFromSupabase()
      setState(liveState)
    } catch (err) {
      notify('Data Sync Failed', err instanceof Error ? err.message : 'Unable to load data from Supabase.', 'error')
    } finally {
      setDataLoading(false)
    }
  }, [notify])

  const clearAuthState = useCallback(() => {
    setAuthUser(null)
    setAuthRole(null)
    setAuthSession({ authenticated: false, portal: null, userId: null })
    setSavedPortalHint(null)
    setState(createEmptyERPState())
  }, [])

  const applyVerifiedSession = useCallback(
    async (userId: string, preferredPortal?: PortalType | null): Promise<{
      ok: boolean
      message: string
      user?: AppUser
      portal?: PortalType
    }> => {
      const profileRes = await fetchAuthenticatedProfile(userId)
      if (!profileRes.ok) {
        await supabase.auth.signOut()
        clearAuthState()
        return { ok: false, message: profileRes.message }
      }

      const { user, role } = profileRes.data
      if (user.status !== 'Active') {
        await supabase.auth.signOut()
        clearAuthState()
        return { ok: false, message: 'This user account is deactivated. Contact Main Admin.' }
      }

      let resolvedPortal: PortalType | null = preferredPortal ?? getSavedPortalHint()
      if (resolvedPortal === 'salesman') {
        if (!isSalesmanEligible(user)) {
          await supabase.auth.signOut()
          clearAuthState()
          return {
            ok: false,
            message: 'This account is configured for ERP Portal access only. Use "Login to ERP" below.',
          }
        }
      } else if (resolvedPortal === 'erp') {
        if (!isErpEligible(user)) {
          await supabase.auth.signOut()
          clearAuthState()
          return {
            ok: false,
            message: 'Salesman-only accounts cannot sign in to the ERP Portal. Use the Salesman Login link below.',
          }
        }
      } else {
        resolvedPortal = isErpEligible(user) ? 'erp' : 'salesman'
      }

      setSavedPortalHint(resolvedPortal)
      setAuthUser(user)
      setAuthRole(role)
      setAuthSession({ authenticated: true, portal: resolvedPortal, userId: user.id })
      await refreshData()
      return { ok: true, message: 'Signed in', user, portal: resolvedPortal }
    },
    [clearAuthState, refreshData]
  )

  useEffect(() => {
    let mounted = true
    const restoreSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (!mounted) return
        if (error || !data.session?.user) {
          clearAuthState()
          return
        }
        await applyVerifiedSession(data.session.user.id, getSavedPortalHint())
      } catch {
        if (mounted) clearAuthState()
      } finally {
        if (mounted) setAuthLoading(false)
      }
    }
    restoreSession()

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY') {
        setAuthRecoveryMode(true)
        setAuthLoading(false)
        return
      }
      if (event === 'SIGNED_OUT' || !session?.user) {
        clearAuthState()
        setAuthLoading(false)
        return
      }
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void applyVerifiedSession(session.user.id, getSavedPortalHint())
      }
    })
    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [applyVerifiedSession, clearAuthState])

  const activeUser = authUser as AppUser
  const activeRole = authRole as RoleDefinition
  const isMainAdmin = Boolean(authSession.authenticated && authUser?.status === 'Active' && authRole?.isMainAdmin)

  const can = (module: ModuleKey, action: PermissionAction): boolean => {
    if (!authSession.authenticated || !authUser || authUser.status !== 'Active' || !authRole) return false
    if (authRole.isMainAdmin) return true
    const perm = authRole.permissions.find((p) => p.module === module)
    return Boolean(perm?.[action])
  }

  const runDbTask = (label: string, fn: () => Promise<void>) => {
    void (async () => {
      try {
        await fn()
        await refreshData()
      } catch (err) {
        const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message || err)
        notify(`${label} Failed`, msg, 'error')
        await refreshData()
      }
    })()
  }

  /**
   * Executes per-row async operations with bounded concurrency and automatic
   * retries so large bulk batches (e.g. 500+ records) complete consistently
   * without aborting on a single transient failure, while reporting live progress.
   */
  const runBulkWithProgress = async <T,>(options: {
    title: string
    subtitle: string
    items: T[]
    skippedCount?: number
    concurrency?: number
    maxRetries?: number
    worker: (item: T) => Promise<void>
    doneTitle: string
    itemLabel: string
    targetStatus: string
    verb?: string
  }): Promise<{ updated: number; skipped: number; failed: number; failedItems: T[] }> => {
    const {
      title,
      subtitle,
      items,
      skippedCount = 0,
      concurrency = 6,
      maxRetries = 2,
      worker,
      doneTitle,
      itemLabel,
      targetStatus,
      verb = 'Changed',
    } = options
    const total = items.length + skippedCount
    let done = skippedCount
    let updated = 0
    let failed = 0
    let firstError = ''
    const failedItems: T[] = []

    let lastEmit = 0
    const emit = (extraSubtitle?: string, force = false) => {
      const now = performance.now()
      if (!force && done < total && now - lastEmit < 80) return
      lastEmit = now
      setBulkProgress({
        title,
        subtitle: extraSubtitle || subtitle,
        done,
        total,
        updated,
        skipped: skippedCount,
        failed,
      })
    }

    emit(undefined, true)

    try {
      if (items.length > 0) {
        let cursor = 0
        const runner = async () => {
          while (cursor < items.length) {
            const idx = cursor++
            const item = items[idx]
            let attempt = 0
            let ok = false
            while (attempt <= maxRetries && !ok) {
              try {
                await worker(item)
                ok = true
                updated++
              } catch (err) {
                attempt++
                if (attempt > maxRetries) {
                  failed++
                  failedItems.push(item)
                  if (!firstError) {
                    firstError =
                      err instanceof Error
                        ? err.message
                        : String((err as { message?: string })?.message || err)
                  }
                } else {
                  await new Promise((r) => setTimeout(r, attempt === 1 ? 300 : 800))
                }
              }
            }
            done++
            emit()
          }
        }
        const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runner())
        await Promise.all(workers)
      }

      emit('Syncing updated records...', true)
      await refreshData()

      const parts = [
        verb === 'Imported'
          ? `Imported ${updated} of ${total} ${itemLabel}`
          : `${verb} ${updated} ${itemLabel} to ${targetStatus}`,
      ]
      if (skippedCount > 0) parts.push(`${skippedCount} skipped`)
      if (failed > 0) parts.push(`${failed} failed`)
      notify(
        doneTitle,
        `${parts.join(', ')}.${failed > 0 && firstError ? ` (${firstError})` : ''}`,
        failed > 0 ? 'warning' : 'success'
      )
      return { updated, skipped: skippedCount, failed, failedItems }
    } finally {
      setBulkProgress(null)
    }
  }

  /**
   * Executes chunked `.in('id', chunk)` status updates for tables without
   * per-row RPC side effects, reporting live progress and syncing after.
   */
  const runChunkedStatusUpdate = async (options: {
    title: string
    table: string
    column: string
    ids: string[]
    skippedCount: number
    targetStatus: string
    doneTitle: string
    itemLabel: string
    chunkSize?: number
  }) => {
    const {
      title,
      table,
      column,
      ids,
      skippedCount,
      targetStatus,
      doneTitle,
      itemLabel,
      chunkSize = 100,
    } = options
    const total = ids.length + skippedCount
    let done = skippedCount
    let updated = 0
    let failed = 0
    let firstError = ''

    const emit = (subtitle?: string, _force = false) => {
      setBulkProgress({
        title,
        subtitle: subtitle || `Applying status "${targetStatus}"...`,
        done,
        total,
        updated,
        skipped: skippedCount,
        failed,
      })
    }

    emit()

    try {
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize)
        const { error } = await supabase
          .from(table)
          .update({ [column]: targetStatus })
          .in('id', chunk)
        if (error) {
          failed += chunk.length
          if (!firstError) firstError = error.message
        } else {
          updated += chunk.length
        }
        done += chunk.length
        emit()
      }

      emit('Syncing updated records...', true)
      await refreshData()

      const parts = [`Changed ${updated} ${itemLabel} to ${targetStatus}`]
      if (skippedCount > 0) parts.push(`${skippedCount} skipped`)
      if (failed > 0) parts.push(`${failed} failed`)
      notify(
        doneTitle,
        `${parts.join(', ')}.${failed > 0 && firstError ? ` (${firstError})` : ''}`,
        failed > 0 ? 'warning' : 'success'
      )
    } finally {
      setBulkProgress(null)
    }
  }

  const logAudit = (_module: string, _action: string, _referenceNumber: string, _details: string) => {
    // Audit entries are persisted authoritatively inside Supabase transactional RPCs.
  }

  // ---------------------------------------------------------------------------
  // Authentication Methods
  // ---------------------------------------------------------------------------
  const clearAuthRecoveryMode = () => setAuthRecoveryMode(false)

  const loginERP: ERPContextValue['loginERP'] = async (email, password) => {
    const emailCheck = validateEmail(email)
    if (!emailCheck.ok) return { ok: false, message: emailCheck.error || 'Enter a valid email address.' }
    const passCheck = validatePassword(password, { isLogin: true })
    if (!passCheck.ok) return { ok: false, message: passCheck.error || 'Enter a valid password.' }
    const cleanEmail = email.trim().toLowerCase()
    const rlKey = `login_erp_${cleanEmail}`
    const rl = checkRateLimit(rlKey, 5, 15 * 60 * 1000)
    if (!rl.allowed) {
      return { ok: false, message: `Too many failed attempts. Please wait ${rl.retryAfterSeconds} seconds and try again.` }
    }
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
      if (error || !data.user) {
        recordRateLimitFailure(rlKey, 5, 15 * 60 * 1000, 5 * 60 * 1000)
        return { ok: false, message: formatAuthError(error, 'Invalid email or password.') }
      }
      resetRateLimit(rlKey)
      const verified = await applyVerifiedSession(data.user.id, 'erp')
      if (!verified.ok) return { ok: false, message: verified.message }
      notify('Welcome to Fredna ERP', `Signed in as ${verified.user!.name} (${verified.user!.role}).`)
      return { ok: true, message: 'Signed in', user: verified.user }
    } catch (err) {
      recordRateLimitFailure(rlKey, 5, 15 * 60 * 1000, 5 * 60 * 1000)
      return { ok: false, message: formatAuthError(err) }
    }
  }

  const loginSalesman: ERPContextValue['loginSalesman'] = async (email, password) => {
    const emailCheck = validateEmail(email)
    if (!emailCheck.ok) return { ok: false, message: emailCheck.error || 'Enter a valid email address.' }
    const passCheck = validatePassword(password, { isLogin: true })
    if (!passCheck.ok) return { ok: false, message: passCheck.error || 'Enter a valid password.' }
    const cleanEmail = email.trim().toLowerCase()
    const rlKey = `login_salesman_${cleanEmail}`
    const rl = checkRateLimit(rlKey, 5, 15 * 60 * 1000)
    if (!rl.allowed) {
      return { ok: false, message: `Too many failed attempts. Please wait ${rl.retryAfterSeconds} seconds and try again.` }
    }
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
      if (error || !data.user) {
        recordRateLimitFailure(rlKey, 5, 15 * 60 * 1000, 5 * 60 * 1000)
        return { ok: false, message: formatAuthError(error, 'Invalid email or password.') }
      }
      resetRateLimit(rlKey)
      const verified = await applyVerifiedSession(data.user.id, 'salesman')
      if (!verified.ok) return { ok: false, message: verified.message }
      notify('Welcome Back', `${verified.user!.name} signed in to Salesman Portal.`)
      return { ok: true, message: 'Signed in', user: verified.user }
    } catch (err) {
      recordRateLimitFailure(rlKey, 5, 15 * 60 * 1000, 5 * 60 * 1000)
      return { ok: false, message: formatAuthError(err) }
    }
  }

  const logout: ERPContextValue['logout'] = async () => {
    try {
      await supabase.auth.signOut()
    } catch {
      // ensure local state always clears
    } finally {
      clearAuthState()
      notify('Logged Out', 'You have been signed out safely.', 'info')
    }
  }

  const requestPasswordReset: ERPContextValue['requestPasswordReset'] = async (email, portal) => {
    const emailCheck = validateEmail(email)
    if (!emailCheck.ok) return { ok: false, message: emailCheck.error || 'Please enter a valid email address.' }
    const cleanEmail = email.trim().toLowerCase()
    const rlKey = `reset_${cleanEmail}`
    const rl = checkRateLimit(rlKey, 3, 15 * 60 * 1000)
    if (!rl.allowed) {
      return { ok: false, message: `Too many reset requests. Please wait ${rl.retryAfterSeconds} seconds.` }
    }
    try {
      recordRateLimitFailure(rlKey, 3, 15 * 60 * 1000, 5 * 60 * 1000)
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/${portal}/login?reset=1`,
      })
      if (error) return { ok: false, message: formatAuthError(error, 'Unable to send password reset email.') }
      return { ok: true, message: 'If an account exists for that email, a password reset link has been sent.' }
    } catch (err) {
      return { ok: false, message: formatAuthError(err) }
    }
  }

  const completePasswordReset: ERPContextValue['completePasswordReset'] = async (newPassword) => {
    const passCheck = validatePassword(newPassword)
    if (!passCheck.ok) return { ok: false, message: passCheck.error || 'Invalid password.' }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) return { ok: false, message: formatAuthError(error, 'Unable to update password.') }
      setAuthRecoveryMode(false)
      notify('Password Updated', 'Your password has been reset.')
      return { ok: true, message: 'Password updated successfully.' }
    } catch (err) {
      return { ok: false, message: formatAuthError(err) }
    }
  }

  const changeOwnPassword: ERPContextValue['changeOwnPassword'] = async (currentPassword, newPassword) => {
    if (!authUser?.email) return { ok: false, message: 'No active authenticated session.' }
    const curCheck = validatePassword(currentPassword, { isLogin: true })
    if (!curCheck.ok) return { ok: false, message: curCheck.error || 'Enter your current password.' }
    const newCheck = validatePassword(newPassword)
    if (!newCheck.ok) return { ok: false, message: newCheck.error || 'Invalid new password.' }
    try {
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: authUser.email,
        password: currentPassword,
      })
      if (verifyErr) return { ok: false, message: 'Current password is incorrect.' }
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) return { ok: false, message: formatAuthError(error, 'Failed to update password.') }
      notify('Password Updated', 'Your login credentials have been updated.')
      return { ok: true, message: 'Password updated successfully.' }
    } catch (err) {
      return { ok: false, message: formatAuthError(err) }
    }
  }

  const resetUserPassword: ERPContextValue['resetUserPassword'] = async (userId) => {
    if (!isMainAdmin) {
      notify('Main Admin Only', 'Only Main Admin can reset user credentials.', 'error')
      return { ok: false, message: 'Only Main Admin can reset passwords.' }
    }
    const target = state.users.find((u) => u.id === userId)
    if (!target?.email) return { ok: false, message: 'User email not found.' }
    const portal: PortalType = target.portalAccess === 'salesman' ? 'salesman' : 'erp'
    const res = await requestPasswordReset(target.email, portal)
    notify(res.ok ? 'Reset Link Sent' : 'Reset Failed', res.ok ? `Password reset email sent to ${target.email}.` : res.message, res.ok ? 'success' : 'error')
    return res
  }

  const getScopedSalesmanCustomers = (user: AppUser = activeUser): Customer[] => {
    if (!user) return []
    const ids = user.assignedCustomerIds || []
    return state.customers.filter((c) => ids.includes(c.id))
  }

  const getScopedSalesmanOrders = (user: AppUser = activeUser): SalesOrder[] => {
    if (!user) return []
    return state.salesOrders.filter((o) => o.salesmanUserId === user.id)
  }

  // ---------------------------------------------------------------------------
  // Masters & Products (Live Supabase)
  // ---------------------------------------------------------------------------
  const addProduct: ERPContextValue['addProduct'] = (product) => {
    const temp: Product = { ...product, id: `tmp-${Date.now()}` }
    runDbTask('Create Product', async () => {
      const { error } = await supabase.rpc('upsert_product_with_stock', {
        p_payload: {
          sku: product.sku,
          name: product.name,
          product_group_id: isValidUuid(product.productGroupId) ? product.productGroupId : null,
          product_subgroup_id: isValidUuid(product.productSubgroupId) ? product.productSubgroupId : null,
          brand: product.brand || '',
          hsn_code: product.hsnCode || '',
          gst_rate: product.gstRate,
          uom: product.uom,
          purchase_price: product.purchasePrice,
          selling_price: product.sellingPrice,
          mrp: product.mrp || 0,
          min_stock_level: product.minStockLevel || 0,
          current_stock: product.currentStock || 0,
          default_warehouse_id: isValidUuid(product.defaultWarehouseId) ? product.defaultWarehouseId : null,
          status: product.status || 'Active',
          description: product.description || null,
        },
      })
      if (error) throw error
      notify('Product Saved', `${product.name} added to Supabase.`)
    })
    return temp
  }

  const updateProduct: ERPContextValue['updateProduct'] = (product) => {
    runDbTask('Update Product', async () => {
      const { error } = await supabase.rpc('upsert_product_with_stock', {
        p_payload: {
          id: product.id,
          sku: product.sku,
          name: product.name,
          product_group_id: isValidUuid(product.productGroupId) ? product.productGroupId : null,
          product_subgroup_id: isValidUuid(product.productSubgroupId) ? product.productSubgroupId : null,
          brand: product.brand || '',
          hsn_code: product.hsnCode || '',
          gst_rate: product.gstRate,
          uom: product.uom,
          purchase_price: product.purchasePrice,
          selling_price: product.sellingPrice,
          mrp: product.mrp || 0,
          min_stock_level: product.minStockLevel || 0,
          current_stock: product.currentStock || 0,
          default_warehouse_id: isValidUuid(product.defaultWarehouseId) ? product.defaultWarehouseId : null,
          status: product.status || 'Active',
          description: product.description || null,
        },
      })
      if (error) throw error
      notify('Product Updated', `${product.name} updated.`)
    })
  }

  const importProducts: ERPContextValue['importProducts'] = (rows) => {
    runDbTask('Import Products', async () => {
      const payloads = rows.map((product) => ({
        sku: product.sku,
        name: product.name,
        product_group_id: isValidUuid(product.productGroupId) ? product.productGroupId : null,
        product_subgroup_id: isValidUuid(product.productSubgroupId) ? product.productSubgroupId : null,
        brand: product.brand || '',
        hsn_code: product.hsnCode || '',
        gst_rate: product.gstRate,
        uom: product.uom,
        purchase_price: product.purchasePrice,
        selling_price: product.sellingPrice,
        mrp: product.mrp || 0,
        min_stock_level: product.minStockLevel || 0,
        current_stock: product.currentStock || 0,
        status: product.status || 'Active',
        description: product.description || null,
      }))
      const result = await bulkUpsertProductsWithStock(payloads, 200)
      notify(
        'Products Imported',
        `${result.succeeded} of ${result.total} product(s) saved to Supabase${result.failed ? ` (${result.failed} failed)` : ''}.`,
        result.failed ? 'warning' : 'success'
      )
    })
    return rows.length
  }

  /**
   * Bulk catalog importer matching the Group / Subgroup / Product sheet format:
   * 1. Creates any missing unique Groups (5-char codes)
   * 2. Creates any missing unique (Group, Subgroup) pairs (5-char codes)
   * 3. Batch-inserts new Products linked to those group & subgroup UUIDs
   */
  const importCatalogProducts: ERPContextValue['importCatalogProducts'] = async (rows) => {
    if (rows.length === 0) return 0

    // Fetch fresh groups, subgroups, and default warehouse
    const [gRes, sgRes, whRes] = await Promise.all([
      supabase.from('product_groups').select('id, code, name'),
      supabase.from('product_subgroups').select('id, code, name, product_group_id'),
      supabase.from('warehouses').select('id, is_default').order('is_default', { ascending: false }).limit(1),
    ])
    if (gRes.error) throw gRes.error
    if (sgRes.error) throw sgRes.error
    if (whRes.error) throw whRes.error

    const defaultWarehouseId = (whRes.data?.[0]?.id as string | undefined) || null
    const groupByName = new Map<string, { id: string; code: string; name: string }>()
    const usedGroupCodes = new Set<string>()
    for (const g of gRes.data || []) {
      usedGroupCodes.add(String(g.code).toUpperCase())
      groupByName.set(normalizeLookupKey(g.name), { id: g.id, code: g.code, name: g.name })
    }

    // 1. Insert missing unique groups
    const newGroupsToInsert: Array<{ code: string; name: string; description: string; status: 'Active' }> = []
    const pendingGroupKeys = new Set<string>()
    for (const row of rows) {
      const gKey = normalizeLookupKey(row.groupName)
      if (!gKey || groupByName.has(gKey) || pendingGroupKeys.has(gKey)) continue
      pendingGroupKeys.add(gKey)
      let code = row.groupCode.toUpperCase()
      if (!/^[A-Z0-9]{5}$/.test(code) || usedGroupCodes.has(code)) {
        code = generateUniqueCode5(row.groupName, usedGroupCodes, '', true)
      }
      usedGroupCodes.add(code)
      newGroupsToInsert.push({
        code,
        name: row.groupName,
        description: `Imported product group: ${row.groupName}`,
        status: 'Active',
      })
    }
    if (newGroupsToInsert.length > 0) {
      const { data: insertedGroups, error: gInsertErr } = await supabase
        .from('product_groups')
        .insert(newGroupsToInsert)
        .select('id, code, name')
      if (gInsertErr) throw gInsertErr
      for (const g of insertedGroups || []) {
        groupByName.set(normalizeLookupKey(g.name), { id: g.id, code: g.code, name: g.name })
      }
    }

    // 2. Insert missing unique (group, subgroup) pairs
    const subgroupByKey = new Map<string, { id: string; code: string; name: string; product_group_id: string }>()
    const usedSubgroupCodes = new Set<string>()
    for (const sg of sgRes.data || []) {
      usedSubgroupCodes.add(String(sg.code).toUpperCase())
      subgroupByKey.set(`${sg.product_group_id}|||${normalizeLookupKey(sg.name)}`, sg)
    }

    const newSubgroupsToInsert: Array<{
      product_group_id: string
      code: string
      name: string
      description: string
      status: 'Active'
    }> = []
    const pendingSubKeys = new Set<string>()
    for (const row of rows) {
      const grp = groupByName.get(normalizeLookupKey(row.groupName))
      if (!grp) continue
      const sgKey = `${grp.id}|||${normalizeLookupKey(row.subgroupName)}`
      if (!row.subgroupName || subgroupByKey.has(sgKey) || pendingSubKeys.has(sgKey)) continue
      pendingSubKeys.add(sgKey)
      let code = row.subgroupCode.toUpperCase()
      if (!/^[A-Z0-9]{5}$/.test(code) || usedSubgroupCodes.has(code)) {
        code = generateUniqueCode5(row.subgroupName, usedSubgroupCodes, grp.code, false)
      }
      usedSubgroupCodes.add(code)
      newSubgroupsToInsert.push({
        product_group_id: grp.id,
        code,
        name: row.subgroupName,
        description: `${grp.name} — ${row.subgroupName}`,
        status: 'Active',
      })
    }
    if (newSubgroupsToInsert.length > 0) {
      const { data: insertedSubs, error: sgInsertErr } = await supabase
        .from('product_subgroups')
        .insert(newSubgroupsToInsert)
        .select('id, code, name, product_group_id')
      if (sgInsertErr) throw sgInsertErr
      for (const sg of insertedSubs || []) {
        subgroupByKey.set(`${sg.product_group_id}|||${normalizeLookupKey(sg.name)}`, sg)
      }
    }

    // 3. Batch-insert products (chunks of 200)
    const payloads = rows.map((row) => {
      const grp = groupByName.get(normalizeLookupKey(row.groupName))
      const sg = grp ? subgroupByKey.get(`${grp.id}|||${normalizeLookupKey(row.subgroupName)}`) : undefined
      return {
        sku: row.sku,
        name: row.name,
        product_group_id: grp?.id || null,
        product_subgroup_id: sg?.id || null,
        brand: row.brand || 'Fredna Dental',
        hsn_code: row.hsnCode || '90212900',
        gst_rate: row.gstRate,
        uom: row.uom || 'PCS',
        purchase_price: row.purchasePrice || 0,
        selling_price: row.sellingPrice || 0,
        mrp: row.mrp || 0,
        min_stock_level: row.minStockLevel || 0,
        current_stock: row.currentStock || 0,
        reserved_stock: 0,
        batch_tracking_enabled: true,
        expiry_tracking_enabled: false,
        default_warehouse_id: defaultWarehouseId,
        status: 'Active' as const,
        description: row.description || null,
      }
    })

    let insertedCount = 0
    const CHUNK = 200
    for (let i = 0; i < payloads.length; i += CHUNK) {
      const slice = payloads.slice(i, i + CHUNK)
      const { error: pErr } = await supabase.from('products').insert(slice)
      if (pErr) throw pErr
      insertedCount += slice.length
    }

    await refreshData()
    notify(
      'Catalog Import Completed',
      `${newGroupsToInsert.length} group(s), ${newSubgroupsToInsert.length} subgroup(s), and ${insertedCount} product(s) added.`
    )
    return insertedCount
  }

  const addProductGroup: ERPContextValue['addProductGroup'] = (group) => {
    const temp: ProductGroup = { ...group, id: `tmp-${Date.now()}` }
    runDbTask('Create Product Group', async () => {
      const { error } = await supabase.from('product_groups').insert({
        code: group.code,
        name: group.name,
        description: group.description || '',
        status: group.status || 'Active',
      })
      if (error) throw error
      notify('Product Group Added', group.name)
    })
    return temp
  }

  const updateProductGroup: ERPContextValue['updateProductGroup'] = (group) => {
    runDbTask('Update Product Group', async () => {
      const { error } = await supabase
        .from('product_groups')
        .update({ code: group.code, name: group.name, description: group.description || '', status: group.status })
        .eq('id', group.id)
      if (error) throw error
      notify('Product Group Updated', group.name)
    })
  }

  const importProductGroups: ERPContextValue['importProductGroups'] = (rows) => {
    runDbTask('Import Product Groups', async () => {
      const { error } = await supabase.from('product_groups').upsert(
        rows.map((g) => ({ code: g.code, name: g.name, description: g.description || '', status: g.status || 'Active' })),
        { onConflict: 'code' }
      )
      if (error) throw error
      notify('Product Groups Imported', `${rows.length} group(s) saved.`)
    })
    return rows.length
  }

  const addProductSubgroup: ERPContextValue['addProductSubgroup'] = (subgroup) => {
    const temp: ProductSubgroup = { ...subgroup, id: `tmp-${Date.now()}` }
    runDbTask('Create Product Subgroup', async () => {
      const { error } = await supabase.from('product_subgroups').insert({
        product_group_id: subgroup.productGroupId,
        code: subgroup.code,
        name: subgroup.name,
        description: subgroup.description || '',
        status: subgroup.status || 'Active',
      })
      if (error) throw error
      notify('Product Subgroup Added', subgroup.name)
    })
    return temp
  }

  const updateProductSubgroup: ERPContextValue['updateProductSubgroup'] = (subgroup) => {
    runDbTask('Update Product Subgroup', async () => {
      const { error } = await supabase
        .from('product_subgroups')
        .update({
          product_group_id: subgroup.productGroupId,
          code: subgroup.code,
          name: subgroup.name,
          description: subgroup.description || '',
          status: subgroup.status,
        })
        .eq('id', subgroup.id)
      if (error) throw error
      notify('Product Subgroup Updated', subgroup.name)
    })
  }

  const importProductSubgroups: ERPContextValue['importProductSubgroups'] = (rows) => {
    runDbTask('Import Product Subgroups', async () => {
      const { error } = await supabase.from('product_subgroups').upsert(
        rows.map((s) => ({
          product_group_id: s.productGroupId,
          code: s.code,
          name: s.name,
          description: s.description || '',
          status: s.status || 'Active',
        })),
        { onConflict: 'code' }
      )
      if (error) throw error
      notify('Product Subgroups Imported', `${rows.length} subgroup(s) saved.`)
    })
    return rows.length
  }

  const addCustomer: ERPContextValue['addCustomer'] = (customer) => {
    const temp: Customer = { ...customer, id: `tmp-${Date.now()}` }
    runDbTask('Create Customer', async () => {
      const { error } = await supabase.from('customers').insert({
        code: customer.code,
        name: customer.name,
        type: customer.type,
        gstin: customer.gstin || '',
        contact_person: customer.contactPerson || '',
        phone: customer.phone || '',
        email: customer.email || '',
        billing_address: customer.billingAddress || '',
        shipping_address: customer.shippingAddress || '',
        city: customer.city || '',
        state: customer.state || '',
        state_code: customer.stateCode || '27',
        credit_limit: customer.creditLimit || 0,
        credit_days: customer.creditDays || 30,
        opening_balance: customer.openingBalance || 0,
        status: customer.status || 'Active',
        created_by: authUser?.id || null,
      })
      if (error) throw error
      notify('Customer Added', customer.name)
    })
    return temp
  }

  const updateCustomer: ERPContextValue['updateCustomer'] = (customer) => {
    runDbTask('Update Customer', async () => {
      const { error } = await supabase
        .from('customers')
        .update({
          code: customer.code,
          name: customer.name,
          type: customer.type,
          gstin: customer.gstin || '',
          contact_person: customer.contactPerson || '',
          phone: customer.phone || '',
          email: customer.email || '',
          billing_address: customer.billingAddress || '',
          shipping_address: customer.shippingAddress || '',
          city: customer.city || '',
          state: customer.state || '',
          state_code: customer.stateCode || '27',
          credit_limit: customer.creditLimit || 0,
          credit_days: customer.creditDays || 30,
          opening_balance: customer.openingBalance || 0,
          status: customer.status,
        })
        .eq('id', customer.id)
      if (error) throw error
      notify('Customer Updated', customer.name)
    })
  }

  const importCustomers: ERPContextValue['importCustomers'] = (rows) => {
    runDbTask('Import Customers', async () => {
      const existingByCode = new Map(state.customers.map((c) => [c.code.trim().toLowerCase(), c]))
      const toInsert: Array<Record<string, unknown>> = []
      const toUpdate: Array<{ id: string; payload: Record<string, unknown> }> = []

      for (const c of rows) {
        const existing = existingByCode.get(c.code.trim().toLowerCase())
        const basePayload: Record<string, unknown> = {
          code: existing ? existing.code : c.code,
          name: c.name,
          type: c.type,
          gstin: c.gstin || '',
          contact_person: c.contactPerson || '',
          phone: c.phone || '',
          email: c.email || '',
          billing_address: c.billingAddress || '',
          shipping_address: c.shippingAddress || '',
          city: c.city || '',
          state: c.state || '',
          state_code: c.stateCode || '27',
          credit_limit: c.creditLimit || 0,
          credit_days: c.creditDays || 30,
          opening_balance: c.openingBalance || 0,
          status: c.status || 'Active',
        }
        if (existing) {
          toUpdate.push({ id: existing.id, payload: basePayload })
        } else {
          toInsert.push({ ...basePayload, created_by: authUser?.id || null })
        }
      }

      if (toInsert.length > 0) {
        await chunkedUpsert('customers', toInsert, 'code', 200)
      }
      for (const item of toUpdate) {
        const { error } = await supabase.from('customers').update(item.payload).eq('id', item.id)
        if (error) throw error
      }

      const parts: string[] = []
      if (toInsert.length > 0) parts.push(`${toInsert.length} created`)
      if (toUpdate.length > 0) parts.push(`${toUpdate.length} updated`)
      notify('Customers Imported', `${parts.join(', ') || '0 changes'}.`)
    })
    return rows.length
  }

  const addSupplier: ERPContextValue['addSupplier'] = (supplier) => {
    const temp: Supplier = { ...supplier, id: `tmp-${Date.now()}` }
    runDbTask('Create Vendor', async () => {
      const { error } = await supabase.from('suppliers').insert({
        code: supplier.code,
        name: supplier.name,
        gstin: supplier.gstin || '',
        contact_person: supplier.contactPerson || '',
        phone: supplier.phone || '',
        email: supplier.email || '',
        address: supplier.address || '',
        city: supplier.city || '',
        state: supplier.state || '',
        state_code: supplier.stateCode || '27',
        payment_terms: supplier.paymentTerms || 'Net 30',
        opening_balance: supplier.openingBalance || 0,
        category_focus: supplier.categoryFocus || '',
        status: supplier.status || 'Active',
      })
      if (error) throw error
      notify('Vendor Added', supplier.name)
    })
    return temp
  }

  const updateSupplier: ERPContextValue['updateSupplier'] = (supplier) => {
    runDbTask('Update Vendor', async () => {
      const { error } = await supabase
        .from('suppliers')
        .update({
          code: supplier.code,
          name: supplier.name,
          gstin: supplier.gstin || '',
          contact_person: supplier.contactPerson || '',
          phone: supplier.phone || '',
          email: supplier.email || '',
          address: supplier.address || '',
          city: supplier.city || '',
          state: supplier.state || '',
          state_code: supplier.stateCode || '27',
          payment_terms: supplier.paymentTerms || 'Net 30',
          opening_balance: supplier.openingBalance || 0,
          category_focus: supplier.categoryFocus || '',
          status: supplier.status,
        })
        .eq('id', supplier.id)
      if (error) throw error
      notify('Vendor Updated', supplier.name)
    })
  }

  const importSuppliers: ERPContextValue['importSuppliers'] = (rows) => {
    runDbTask('Import Vendors', async () => {
      await chunkedUpsert(
        'suppliers',
        rows.map((s) => ({
          code: s.code,
          name: s.name,
          gstin: s.gstin || '',
          contact_person: s.contactPerson || '',
          phone: s.phone || '',
          email: s.email || '',
          address: s.address || '',
          city: s.city || '',
          state: s.state || '',
          state_code: s.stateCode || '27',
          payment_terms: s.paymentTerms || 'Net 30',
          opening_balance: s.openingBalance || 0,
          category_focus: s.categoryFocus || '',
          status: s.status || 'Active',
        })),
        'code',
        200
      )
      notify('Vendors Imported', `${rows.length} vendor(s) saved.`)
    })
    return rows.length
  }

  const addWarehouse: ERPContextValue['addWarehouse'] = (wh) => {
    const temp: Warehouse = { ...wh, id: `tmp-${Date.now()}` }
    runDbTask('Add Warehouse', async () => {
      const { error } = await supabase.from('warehouses').insert({
        code: wh.code,
        name: wh.name,
        location: wh.location || '',
        city: wh.city || '',
        state: wh.state || '',
        manager_name: wh.manager || '',
        is_default: wh.isDefault,
        status: 'Active',
      })
      if (error) throw error
      notify('Warehouse Added', wh.name)
    })
    return temp
  }

  // ---------------------------------------------------------------------------
  // Sales Orders (Atomic Supabase RPCs)
  // ---------------------------------------------------------------------------
  const createSalesOrder: ERPContextValue['createSalesOrder'] = (payload) => {
    if (authSession.portal === 'salesman' && authUser) {
      const allowed = new Set(getScopedSalesmanCustomers(authUser).map((c) => c.id))
      if (!allowed.has(payload.customerId)) {
        notify('Unauthorized Customer', 'You can only create orders for assigned customers.', 'error')
        return null
      }
    }
    const totals = calculateDocumentTotals(payload.items)
    const temp: SalesOrder = {
      id: `tmp-${Date.now()}`,
      orderNumber: 'Saving...',
      orderDate: payload.orderDate,
      expectedDeliveryDate: payload.expectedDeliveryDate,
      customerId: payload.customerId,
      salesperson: payload.salesperson || authUser?.name || '',
      salesmanUserId: authUser?.id,
      status: 'Draft',
      items: payload.items,
      ...totals,
      stockReserved: false,
      notes: payload.notes,
    }
    runDbTask('Create Order', async () => {
      const { data, error } = await supabase.rpc('save_sales_order', {
        p_order_id: null,
        p_customer_id: payload.customerId,
        p_order_date: payload.orderDate,
        p_expected_delivery_date: payload.expectedDeliveryDate || null,
        p_items: serializeItemsForRpc(payload.items),
        p_notes: payload.notes || null,
        p_adjustment_reason: null,
        p_include_gst: Boolean(payload.includeGst),
      })
      if (error) throw error
      notify('Order Created', `Saved as ${(data as any)?.order_number || 'Draft order'}.`)
    })
    return temp
  }

  const updateSalesOrder: ERPContextValue['updateSalesOrder'] = (orderId, patch) => {
    const existing = state.salesOrders.find((o) => o.id === orderId)
    if (!existing) return { ok: false, message: 'Order not found.' }
    runDbTask('Update Order', async () => {
      const { data, error } = await supabase.rpc('save_sales_order', {
        p_order_id: orderId,
        p_customer_id: patch.customerId,
        p_order_date: patch.orderDate,
        p_expected_delivery_date: patch.expectedDeliveryDate || null,
        p_items: serializeItemsForRpc(patch.items),
        p_notes: patch.notes || null,
        p_adjustment_reason: patch.adjustmentReason || null,
        p_include_gst: Boolean(patch.includeGst),
      })
      if (error) throw error
      notify('Order Updated', `${(data as any)?.order_number || existing.orderNumber} saved.`)
    })
    return { ok: true, message: 'Order updated.' }
  }

  const deleteDraftSalesOrder: ERPContextValue['deleteDraftSalesOrder'] = (orderId) => {
    runDbTask('Delete Order', async () => {
      const { error } = await supabase.rpc('delete_draft_sales_order', { p_order_id: orderId })
      if (error) throw error
      notify('Draft Deleted', 'Draft sales order deleted.', 'info')
    })
    return { ok: true, message: 'Deleting draft order...' }
  }

  const approveSalesOrder: ERPContextValue['approveSalesOrder'] = (orderId) => {
    runDbTask('Approve Order', async () => {
      const { data, error } = await supabase.rpc('approve_sales_order', { p_order_id: orderId })
      if (error) throw error
      notify('Order Approved', `${(data as any)?.order_number || 'Order'} approved and stock reserved.`)
    })
    return { ok: true, message: 'Approving order...' }
  }

  const cancelSalesOrder: ERPContextValue['cancelSalesOrder'] = (orderId) => {
    runDbTask('Cancel Order', async () => {
      const { error } = await supabase.rpc('cancel_sales_order', { p_order_id: orderId, p_reason: 'Cancelled from ERP' })
      if (error) throw error
      notify('Order Cancelled', 'Order cancelled and reserved stock released.', 'info')
    })
  }

  const bulkUpdateOrderStatus: ERPContextValue['bulkUpdateOrderStatus'] = (orderIds, targetStatus) => {
    if (orderIds.length === 0) return
    const eligible: string[] = []
    let skipped = 0
    for (const id of orderIds) {
      const ord = state.salesOrders.find((o) => o.id === id)
      if (!ord || ord.status === targetStatus) {
        skipped++
        continue
      }
      if (targetStatus === 'Approved' && ord.status !== 'Draft') {
        skipped++
        continue
      }
      if (targetStatus === 'Invoiced' && ord.status !== 'Approved') {
        skipped++
        continue
      }
      if (targetStatus === 'Cancelled' && ord.status === 'Invoiced') {
        skipped++
        continue
      }
      eligible.push(id)
    }
    const today = toISODate(new Date())
    void runBulkWithProgress({
      title: `Updating Orders to ${targetStatus}`,
      subtitle: `Processing ${orderIds.length} selected order(s)...`,
      items: eligible,
      skippedCount: skipped,
      concurrency: targetStatus === 'Invoiced' ? 5 : 16,
      doneTitle: 'Orders Updated',
      itemLabel: 'order(s)',
      targetStatus,
      worker: async (id) => {
        if (targetStatus === 'Approved') {
          const { error } = await supabase.rpc('approve_sales_order', { p_order_id: id })
          if (error) throw error
        } else if (targetStatus === 'Invoiced') {
          const { error } = await supabase.rpc('convert_order_to_invoice', {
            p_order_id: id,
            p_invoice_date: today,
          })
          if (error) throw error
        } else if (targetStatus === 'Cancelled') {
          const { error } = await supabase.rpc('cancel_sales_order', {
            p_order_id: id,
            p_reason: 'Bulk cancelled from Orders page',
          })
          if (error) throw error
        } else {
          const { error } = await supabase.from('sales_orders').update({ status: targetStatus }).eq('id', id)
          if (error) throw error
        }
      },
    })
  }

  const convertOrderToInvoice: ERPContextValue['convertOrderToInvoice'] = (orderId) => {
    const ord = state.salesOrders.find((o) => o.id === orderId)
    if (!ord) return null
    const temp: SalesInvoice = {
      id: `tmp-${Date.now()}`,
      invoiceNumber: 'Generating...',
      invoiceDate: toISODate(new Date()),
      dueDate: addDaysISO(toISODate(new Date()), 30),
      customerId: ord.customerId,
      placeOfSupply: '',
      placeOfSupplyCode: '27',
      paymentTerms: 'Net 30',
      sourceType: 'Order',
      sourceId: ord.id,
      orderReference: ord.orderNumber,
      salesperson: ord.salesperson,
      items: ord.items,
      subtotal: ord.subtotal,
      totalDiscount: ord.totalDiscount,
      taxableAmount: ord.taxableAmount,
      cgstTotal: ord.cgstTotal,
      sgstTotal: ord.sgstTotal,
      igstTotal: ord.igstTotal,
      roundOff: ord.roundOff,
      grandTotal: ord.grandTotal,
      paidAmount: 0,
      status: 'Unpaid',
    }
    runDbTask('Generate Invoice', async () => {
      const { data, error } = await supabase.rpc('convert_order_to_invoice', {
        p_order_id: orderId,
        p_invoice_date: toISODate(new Date()),
      })
      if (error) throw error
      notify('Invoice Generated', `Issued ${(data as any)?.invoice_number}.`)
    })
    return temp
  }

  const importSalesOrders: ERPContextValue['importSalesOrders'] = async (rows, onFailedItems) => {
    if (rows.length === 0) return 0
    const res = await runBulkWithProgress({
      title: 'Importing Sales Orders',
      subtitle: `Saving ${rows.length} order(s) to database...`,
      items: rows,
      concurrency: 5,
      maxRetries: 3,
      doneTitle: 'Orders Imported',
      itemLabel: 'order(s)',
      targetStatus: 'Draft',
      verb: 'Imported',
      worker: async (r) => {
        const { error } = await supabase.rpc('save_sales_order', {
          p_order_id: null,
          p_customer_id: r.customerId,
          p_order_date: r.orderDate,
          p_expected_delivery_date: r.expectedDeliveryDate || null,
          p_items: serializeItemsForRpc(r.items),
          p_notes: r.notes || null,
          p_adjustment_reason: null,
        })
        if (error) throw error
      },
    })
    onFailedItems?.(res.failedItems)
    return res.updated
  }

  // ---------------------------------------------------------------------------
  // Surgical Guides (Atomic Supabase RPCs)
  // ---------------------------------------------------------------------------
  const addSurgicalGuideProduct: ERPContextValue['addSurgicalGuideProduct'] = (sgp) => {
    const temp: SurgicalGuideProduct = { ...sgp, id: `tmp-${Date.now()}` }
    runDbTask('Add Surgical Guide Product', async () => {
      const { error } = await supabase.from('surgical_guide_products').insert({
        code: sgp.code,
        name: sgp.name,
        hsn_code: sgp.hsnCode || '',
        gst_rate: sgp.gstRate,
        default_amount: sgp.defaultAmount,
        status: sgp.status || 'Active',
        description: sgp.description || null,
      })
      if (error) throw error
      notify('Surgical Guide Product Added', sgp.name)
    })
    return temp
  }

  const updateSurgicalGuideProduct: ERPContextValue['updateSurgicalGuideProduct'] = (sgp) => {
    runDbTask('Update Surgical Guide Product', async () => {
      const { error } = await supabase
        .from('surgical_guide_products')
        .update({
          code: sgp.code,
          name: sgp.name,
          hsn_code: sgp.hsnCode || '',
          gst_rate: sgp.gstRate,
          default_amount: sgp.defaultAmount,
          status: sgp.status,
          description: sgp.description || null,
        })
        .eq('id', sgp.id)
      if (error) throw error
      notify('Surgical Guide Product Updated', sgp.name)
    })
  }

  const importSurgicalGuideProducts: ERPContextValue['importSurgicalGuideProducts'] = (rows) => {
    runDbTask('Import Surgical Guide Products', async () => {
      const { error } = await supabase.from('surgical_guide_products').upsert(
        rows.map((s) => ({
          code: s.code,
          name: s.name,
          hsn_code: s.hsnCode || '',
          gst_rate: s.gstRate,
          default_amount: s.defaultAmount,
          status: s.status || 'Active',
          description: s.description || null,
        })),
        { onConflict: 'code' }
      )
      if (error) throw error
      notify('Surgical Guide Products Imported', `${rows.length} record(s) saved.`)
    })
    return rows.length
  }

  const createSurgicalGuide: ERPContextValue['createSurgicalGuide'] = (payload) => {
    const temp: SurgicalGuideOrder = {
      ...payload,
      id: `tmp-${Date.now()}`,
      guideNumber: 'Saving...',
      taxableAmount: round2((payload.amount || 0) + (payload.courierCharges || 0)),
      cgstTotal: 0,
      sgstTotal: 0,
      igstTotal: 0,
      roundOff: 0,
      grandTotal: round2((payload.amount || 0) + (payload.courierCharges || 0)),
      orderStatus: payload.orderStatus || 'Draft',
    }
    runDbTask('Create Surgical Guide', async () => {
      const { data, error } = await supabase.rpc('save_surgical_guide', {
        p_payload: {
          order_date: payload.orderDate,
          expected_date: payload.expectedDate || null,
          customer_id: payload.customerId,
          surgical_guide_product_id: isValidUuid(payload.surgicalGuideProductId) ? payload.surgicalGuideProductId : null,
          product_description: payload.productDescription || '',
          hsn_code: payload.hsnCode || '',
          patient_name: payload.patientName || '',
          doctor_name: payload.doctorName || '',
          case_type: payload.caseType,
          arch_type: payload.archType,
          implant_system: payload.implantSystem || '',
          teeth_count: payload.teethCount || 1,
          scan_reference: payload.scanReference || '',
          amount: payload.amount || 0,
          courier_charges: payload.courierCharges || 0,
          gst_rate: payload.gstRate,
          include_gst: Boolean(payload.includeGst),
          order_status: payload.orderStatus || 'Draft',
          notes: payload.notes || null,
        },
        p_adjustment_reason: null,
      })
      if (error) throw error
      notify('Surgical Guide Created', `Saved as ${(data as any)?.guide_number}.`)
    })
    return temp
  }

  const updateSurgicalGuide: ERPContextValue['updateSurgicalGuide'] = (guide, adjustmentReason) => {
    runDbTask('Update Surgical Guide', async () => {
      const { error } = await supabase.rpc('save_surgical_guide', {
        p_payload: {
          id: guide.id,
          order_date: guide.orderDate,
          expected_date: guide.expectedDate || null,
          customer_id: guide.customerId,
          surgical_guide_product_id: isValidUuid(guide.surgicalGuideProductId) ? guide.surgicalGuideProductId : null,
          product_description: guide.productDescription || '',
          hsn_code: guide.hsnCode || '',
          patient_name: guide.patientName || '',
          doctor_name: guide.doctorName || '',
          case_type: guide.caseType,
          arch_type: guide.archType,
          implant_system: guide.implantSystem || '',
          teeth_count: guide.teethCount || 1,
          scan_reference: guide.scanReference || '',
          amount: guide.amount || 0,
          courier_charges: guide.courierCharges || 0,
          gst_rate: guide.gstRate,
          include_gst: Boolean(guide.includeGst),
          notes: guide.notes || null,
        },
        p_adjustment_reason: adjustmentReason || null,
      })
      if (error) throw error
      notify('Surgical Guide Updated', guide.guideNumber)
    })
    return { ok: true, message: 'Surgical guide updated.' }
  }

  const approveSurgicalGuide: ERPContextValue['approveSurgicalGuide'] = (guideId) => {
    runDbTask('Approve Surgical Guide', async () => {
      const { data, error } = await supabase.rpc('approve_surgical_guide', { p_guide_id: guideId })
      if (error) throw error
      notify('Surgical Guide Approved', `${(data as any)?.guide_number} approved.`)
    })
    return { ok: true, message: 'Approving...' }
  }

  const bulkUpdateSurgicalGuideStatus: ERPContextValue['bulkUpdateSurgicalGuideStatus'] = (guideIds, targetStatus) => {
    if (guideIds.length === 0) return
    const eligible: string[] = []
    let skipped = 0
    for (const id of guideIds) {
      const sg = state.surgicalGuides.find((g) => g.id === id)
      if (!sg || sg.orderStatus === targetStatus) {
        skipped++
        continue
      }
      if (targetStatus === 'Approved' && sg.orderStatus !== 'Draft') {
        skipped++
        continue
      }
      if (targetStatus === 'Invoiced' && sg.orderStatus !== 'Approved') {
        skipped++
        continue
      }
      eligible.push(id)
    }
    const today = toISODate(new Date())
    void runBulkWithProgress({
      title: `Updating Surgical Guides to ${targetStatus}`,
      subtitle: `Processing ${guideIds.length} selected surgical guide(s)...`,
      items: eligible,
      skippedCount: skipped,
      concurrency: targetStatus === 'Invoiced' ? 5 : 16,
      doneTitle: 'Surgical Guides Updated',
      itemLabel: 'surgical guide(s)',
      targetStatus,
      worker: async (id) => {
        if (targetStatus === 'Approved') {
          const { error } = await supabase.rpc('approve_surgical_guide', { p_guide_id: id })
          if (error) throw error
        } else if (targetStatus === 'Invoiced') {
          const { error } = await supabase.rpc('convert_surgical_guide_to_invoice', {
            p_guide_id: id,
            p_invoice_date: today,
          })
          if (error) throw error
        } else {
          const { error } = await supabase
            .from('surgical_guide_orders')
            .update({ order_status: targetStatus })
            .eq('id', id)
          if (error) throw error
        }
      },
    })
  }

  const convertSurgicalGuideToInvoice: ERPContextValue['convertSurgicalGuideToInvoice'] = (guideId) => {
    const sg = state.surgicalGuides.find((g) => g.id === guideId)
    if (!sg) return null
    const temp: SalesInvoice = {
      id: `tmp-${Date.now()}`,
      invoiceNumber: 'Generating...',
      invoiceDate: toISODate(new Date()),
      dueDate: addDaysISO(toISODate(new Date()), 30),
      customerId: sg.customerId,
      placeOfSupply: '',
      placeOfSupplyCode: '27',
      paymentTerms: 'Net 30',
      sourceType: 'Surgical Guide',
      sourceId: sg.id,
      orderReference: sg.guideNumber,
      salesperson: '',
      items: [],
      subtotal: sg.taxableAmount,
      totalDiscount: 0,
      taxableAmount: sg.taxableAmount,
      cgstTotal: sg.cgstTotal,
      sgstTotal: sg.sgstTotal,
      igstTotal: sg.igstTotal,
      roundOff: sg.roundOff,
      grandTotal: sg.grandTotal,
      paidAmount: 0,
      status: 'Unpaid',
    }
    runDbTask('Invoice Surgical Guide', async () => {
      const { data, error } = await supabase.rpc('convert_surgical_guide_to_invoice', {
        p_guide_id: guideId,
        p_invoice_date: toISODate(new Date()),
      })
      if (error) throw error
      notify('Invoice Generated', `Issued ${(data as any)?.invoice_number}.`)
    })
    return temp
  }

  const importSurgicalGuides: ERPContextValue['importSurgicalGuides'] = async (rows, onFailedItems) => {
    if (rows.length === 0) return 0
    const res = await runBulkWithProgress({
      title: 'Importing Surgical Guides',
      subtitle: `Saving ${rows.length} surgical guide(s) to database...`,
      items: rows,
      concurrency: 5,
      maxRetries: 3,
      doneTitle: 'Surgical Guides Imported',
      itemLabel: 'surgical guide(s)',
      targetStatus: 'Draft',
      verb: 'Imported',
      worker: async (payload) => {
        const { error } = await supabase.rpc('save_surgical_guide', {
          p_payload: {
            order_date: payload.orderDate,
            expected_date: payload.expectedDate || null,
            customer_id: payload.customerId,
            surgical_guide_product_id: isValidUuid(payload.surgicalGuideProductId)
              ? payload.surgicalGuideProductId
              : null,
            product_description: payload.productDescription || '',
            hsn_code: payload.hsnCode || '',
            patient_name: payload.patientName || '',
            doctor_name: payload.doctorName || '',
            case_type: payload.caseType,
            arch_type: payload.archType,
            implant_system: payload.implantSystem || '',
            teeth_count: payload.teethCount || 1,
            scan_reference: payload.scanReference || '',
            amount: payload.amount || 0,
            courier_charges: payload.courierCharges || 0,
            gst_rate: payload.gstRate,
            order_status: 'Draft',
            notes: payload.notes || null,
          },
          p_adjustment_reason: null,
        })
        if (error) throw error
      },
    })
    onFailedItems?.(res.failedItems)
    return res.updated
  }

  // ---------------------------------------------------------------------------
  // Invoices
  // ---------------------------------------------------------------------------
  const cancelSalesInvoice: ERPContextValue['cancelSalesInvoice'] = (invoiceId) => {
    runDbTask('Cancel Invoice', async () => {
      const { error } = await supabase.rpc('cancel_sales_invoice', {
        p_invoice_id: invoiceId,
        p_reason: 'Cancelled from Invoices page',
      })
      if (error) throw error
      notify('Invoice Cancelled', 'Stock reversed and linked order reopened.', 'info')
    })
  }

  const bulkUpdateInvoiceStatus: ERPContextValue['bulkUpdateInvoiceStatus'] = (invoiceIds, targetStatus) => {
    if (invoiceIds.length === 0) return
    if (targetStatus === 'Cancelled') {
      const eligible = invoiceIds.filter((id) => {
        const inv = state.salesInvoices.find((i) => i.id === id)
        return inv && inv.status !== 'Cancelled'
      })
      void runBulkWithProgress({
        title: 'Cancelling Selected Invoices',
        subtitle: `Processing ${invoiceIds.length} selected invoice(s)...`,
        items: eligible,
        skippedCount: invoiceIds.length - eligible.length,
        concurrency: 10,
        doneTitle: 'Invoices Updated',
        itemLabel: 'invoice(s)',
        targetStatus,
        worker: async (id) => {
          const { error } = await supabase.rpc('cancel_sales_invoice', {
            p_invoice_id: id,
            p_reason: 'Bulk cancelled from Invoices page',
          })
          if (error) throw error
        },
      })
      return
    }
    const eligibleIds = invoiceIds.filter((id) => {
      const inv = state.salesInvoices.find((i) => i.id === id)
      return inv && inv.status !== 'Cancelled' && inv.status !== targetStatus
    })
    void runChunkedStatusUpdate({
      title: `Updating Invoices to ${targetStatus}`,
      table: 'sales_invoices',
      column: 'status',
      ids: eligibleIds,
      skippedCount: invoiceIds.length - eligibleIds.length,
      targetStatus,
      doneTitle: 'Invoices Updated',
      itemLabel: 'invoice(s)',
    })
  }

  // ---------------------------------------------------------------------------
  // Purchases (Atomic Supabase RPCs)
  // ---------------------------------------------------------------------------
  const createPurchaseInvoice: ERPContextValue['createPurchaseInvoice'] = (payload) => {
    const totals = calculateDocumentTotals(payload.items)
    const temp: PurchaseInvoice = {
      id: `tmp-${Date.now()}`,
      billNumber: 'Saving...',
      supplierInvoiceNumber: payload.supplierInvoiceNumber,
      billDate: payload.billDate,
      dueDate: payload.dueDate,
      supplierId: payload.supplierId,
      items: payload.items,
      taxableAmount: totals.taxableAmount,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      grandTotal: totals.grandTotal,
      paidAmount: 0,
      status: 'Unpaid',
      notes: payload.notes,
    }
    runDbTask('Save Purchase', async () => {
      const { data, error } = await supabase.rpc('save_purchase_invoice', {
        p_purchase_id: null,
        p_supplier_id: payload.supplierId,
        p_supplier_invoice_number: payload.supplierInvoiceNumber,
        p_bill_date: payload.billDate,
        p_due_date: payload.dueDate,
        p_items: serializeItemsForRpc(payload.items),
        p_notes: payload.notes || null,
        p_skip_stock_update: Boolean(payload.skipStockUpdate),
      })
      if (error) throw error
      notify('Purchase Recorded', `Saved as ${(data as any)?.bill_number} and stock updated.`)
    })
    return temp
  }

  const updatePurchaseInvoice: ERPContextValue['updatePurchaseInvoice'] = (purchaseId, patch) => {
    runDbTask('Update Purchase', async () => {
      const { data, error } = await supabase.rpc('save_purchase_invoice', {
        p_purchase_id: purchaseId,
        p_supplier_id: patch.supplierId,
        p_supplier_invoice_number: patch.supplierInvoiceNumber,
        p_bill_date: patch.billDate,
        p_due_date: patch.dueDate,
        p_items: serializeItemsForRpc(patch.items),
        p_notes: patch.notes || null,
        p_skip_stock_update: false,
      })
      if (error) throw error
      notify('Purchase Updated', `${(data as any)?.bill_number} updated with stock delta.`)
    })
    return { ok: true, message: 'Purchase updated.' }
  }

  const reversePurchaseInvoice: ERPContextValue['reversePurchaseInvoice'] = (purchaseId) => {
    runDbTask('Reverse Purchase', async () => {
      const { error } = await supabase.rpc('reverse_purchase_invoice', {
        p_purchase_id: purchaseId,
        p_reason: 'Reversed from Purchases page',
      })
      if (error) throw error
      notify('Purchase Reversed', 'Inward stock reversed.', 'info')
    })
    return { ok: true, message: 'Reversing purchase...' }
  }

  const bulkUpdatePurchaseStatus: ERPContextValue['bulkUpdatePurchaseStatus'] = (purchaseIds, targetStatus) => {
    if (purchaseIds.length === 0) return
    if (targetStatus === 'Reversed') {
      const eligible = purchaseIds.filter((id) => {
        const p = state.purchaseInvoices.find((x) => x.id === id)
        return p && p.status !== 'Reversed'
      })
      void runBulkWithProgress({
        title: 'Reversing Selected Purchases',
        subtitle: `Processing ${purchaseIds.length} selected purchase(s)...`,
        items: eligible,
        skippedCount: purchaseIds.length - eligible.length,
        concurrency: 10,
        doneTitle: 'Purchases Updated',
        itemLabel: 'purchase(s)',
        targetStatus,
        worker: async (id) => {
          const { error } = await supabase.rpc('reverse_purchase_invoice', {
            p_purchase_id: id,
            p_reason: 'Bulk reversed from Purchases page',
          })
          if (error) throw error
        },
      })
      return
    }
    const eligibleIds = purchaseIds.filter((id) => {
      const p = state.purchaseInvoices.find((x) => x.id === id)
      return p && p.status !== 'Reversed' && p.status !== targetStatus
    })
    void runChunkedStatusUpdate({
      title: `Updating Purchases to ${targetStatus}`,
      table: 'purchase_invoices',
      column: 'status',
      ids: eligibleIds,
      skippedCount: purchaseIds.length - eligibleIds.length,
      targetStatus,
      doneTitle: 'Purchases Updated',
      itemLabel: 'purchase(s)',
    })
  }

  const bulkUpdateCreditNoteStatus: ERPContextValue['bulkUpdateCreditNoteStatus'] = (creditNoteIds, targetStatus) => {
    if (creditNoteIds.length === 0) return
    const eligibleIds = creditNoteIds.filter((id) => {
      const cn = state.creditNotes.find((x) => x.id === id)
      return cn && cn.status !== targetStatus
    })
    void runChunkedStatusUpdate({
      title: `Updating Credit Notes to ${targetStatus}`,
      table: 'credit_notes',
      column: 'status',
      ids: eligibleIds,
      skippedCount: creditNoteIds.length - eligibleIds.length,
      targetStatus,
      doneTitle: 'Credit Notes Updated',
      itemLabel: 'credit note(s)',
    })
  }

  const bulkUpdateDebitNoteStatus: ERPContextValue['bulkUpdateDebitNoteStatus'] = (debitNoteIds, targetStatus) => {
    if (debitNoteIds.length === 0) return
    const eligibleIds = debitNoteIds.filter((id) => {
      const dn = state.debitNotes.find((x) => x.id === id)
      return dn && dn.status !== targetStatus
    })
    void runChunkedStatusUpdate({
      title: `Updating Debit Notes to ${targetStatus}`,
      table: 'debit_notes',
      column: 'status',
      ids: eligibleIds,
      skippedCount: debitNoteIds.length - eligibleIds.length,
      targetStatus,
      doneTitle: 'Debit Notes Updated',
      itemLabel: 'debit note(s)',
    })
  }

  const importPurchases: ERPContextValue['importPurchases'] = async (rows, onFailedItems) => {
    if (rows.length === 0) return 0
    const res = await runBulkWithProgress({
      title: 'Importing Purchases',
      subtitle: `Saving ${rows.length} purchase(s) to database...`,
      items: rows,
      concurrency: 5,
      maxRetries: 3,
      doneTitle: 'Purchases Imported',
      itemLabel: 'purchase(s)',
      targetStatus: 'Saved',
      verb: 'Imported',
      worker: async (r) => {
        const { error } = await supabase.rpc('save_purchase_invoice', {
          p_purchase_id: null,
          p_supplier_id: r.supplierId,
          p_supplier_invoice_number: r.supplierInvoiceNumber,
          p_bill_date: r.billDate,
          p_due_date: r.dueDate,
          p_items: serializeItemsForRpc(r.items),
          p_notes: r.notes || null,
          p_skip_stock_update: false,
        })
        if (error) throw error
      },
    })
    onFailedItems?.(res.failedItems)
    return res.updated
  }

  // ---------------------------------------------------------------------------
  // Credit Notes & Debit Notes (Atomic Supabase RPCs)
  // ---------------------------------------------------------------------------
  const createCreditNote: ERPContextValue['createCreditNote'] = (payload) => {
    const temp: CreditNote = {
      id: `tmp-${Date.now()}`,
      creditNoteNumber: 'Saving...',
      date: payload.date,
      customerId: payload.customerId,
      invoiceId: payload.invoiceId,
      invoiceNumber: payload.invoiceNumber,
      noteKind: payload.noteKind,
      affectsInventory: payload.affectsInventory,
      items: payload.items,
      reason: payload.reason,
      taxableAmount: payload.taxableAmount,
      cgstTotal: payload.cgstTotal,
      sgstTotal: payload.sgstTotal,
      igstTotal: payload.igstTotal,
      totalAmount: payload.totalAmount,
      adjustedAmount: payload.totalAmount,
      status: 'Adjusted',
    }
    const finGstRate =
      payload.taxableAmount > 0
        ? Math.round(((payload.cgstTotal + payload.sgstTotal + payload.igstTotal) / payload.taxableAmount) * 100)
        : 0
    runDbTask('Issue Credit Note', async () => {
      const { data, error } = await supabase.rpc('create_credit_note', {
        p_payload: {
          note_date: payload.date,
          customer_id: payload.customerId,
          sales_invoice_id: isValidUuid(payload.invoiceId) ? payload.invoiceId : null,
          note_kind: payload.noteKind,
          affects_inventory: payload.affectsInventory,
          reason: payload.reason,
          taxable_amount: payload.taxableAmount,
          gst_rate: [0, 5, 12, 18, 28].includes(finGstRate) ? finGstRate : 0,
          items: payload.items ? serializeItemsForRpc(payload.items) : [],
        },
      })
      if (error) throw error
      notify('Credit Note Issued', `Created ${(data as any)?.credit_note_number}.`)
    })
    return temp
  }

  const importCreditNotes: ERPContextValue['importCreditNotes'] = async (rows, onFailedItems) => {
    if (rows.length === 0) return 0
    const res = await runBulkWithProgress({
      title: 'Importing Credit Notes',
      subtitle: `Saving ${rows.length} credit note(s) to database...`,
      items: rows,
      concurrency: 5,
      maxRetries: 3,
      doneTitle: 'Credit Notes Imported',
      itemLabel: 'credit note(s)',
      targetStatus: 'Saved',
      verb: 'Imported',
      worker: async (payload) => {
        const finGstRate =
          payload.taxableAmount > 0
            ? Math.round(
                ((payload.cgstTotal + payload.sgstTotal + payload.igstTotal) /
                  payload.taxableAmount) *
                  100
              )
            : 0
        const { error } = await supabase.rpc('create_credit_note', {
          p_payload: {
            note_date: payload.date,
            customer_id: payload.customerId,
            sales_invoice_id: isValidUuid(payload.invoiceId) ? payload.invoiceId : null,
            note_kind: payload.noteKind,
            affects_inventory: payload.affectsInventory,
            reason: payload.reason,
            taxable_amount: payload.taxableAmount,
            gst_rate: [0, 5, 12, 18, 28].includes(finGstRate) ? finGstRate : 0,
            items: payload.items ? serializeItemsForRpc(payload.items) : [],
          },
        })
        if (error) throw error
      },
    })
    onFailedItems?.(res.failedItems)
    return res.updated
  }

  const createDebitNote: ERPContextValue['createDebitNote'] = (payload) => {
    const temp: DebitNote = {
      id: `tmp-${Date.now()}`,
      debitNoteNumber: 'Saving...',
      date: payload.date,
      vendorId: payload.vendorId,
      purchaseInvoiceId: payload.purchaseInvoiceId,
      purchaseBillNumber: payload.purchaseBillNumber,
      noteKind: payload.noteKind,
      affectsInventory: payload.affectsInventory,
      items: payload.items,
      reason: payload.reason,
      taxableAmount: payload.taxableAmount,
      cgstTotal: payload.cgstTotal,
      sgstTotal: payload.sgstTotal,
      igstTotal: payload.igstTotal,
      totalAmount: payload.totalAmount,
      status: 'Adjusted',
    }
    const finGstRate =
      payload.taxableAmount > 0
        ? Math.round(((payload.cgstTotal + payload.sgstTotal + payload.igstTotal) / payload.taxableAmount) * 100)
        : 0
    runDbTask('Issue Debit Note', async () => {
      const { data, error } = await supabase.rpc('create_debit_note', {
        p_payload: {
          note_date: payload.date,
          vendor_id: payload.vendorId,
          purchase_invoice_id: isValidUuid(payload.purchaseInvoiceId) ? payload.purchaseInvoiceId : null,
          note_kind: payload.noteKind,
          affects_inventory: payload.affectsInventory,
          reason: payload.reason,
          taxable_amount: payload.taxableAmount,
          gst_rate: [0, 5, 12, 18, 28].includes(finGstRate) ? finGstRate : 0,
          items: payload.items ? serializeItemsForRpc(payload.items) : [],
        },
      })
      if (error) throw error
      notify('Debit Note Issued', `Created ${(data as any)?.debit_note_number}.`)
    })
    return temp
  }

  const importDebitNotes: ERPContextValue['importDebitNotes'] = async (rows, onFailedItems) => {
    if (rows.length === 0) return 0
    const res = await runBulkWithProgress({
      title: 'Importing Debit Notes',
      subtitle: `Saving ${rows.length} debit note(s) to database...`,
      items: rows,
      concurrency: 5,
      maxRetries: 3,
      doneTitle: 'Debit Notes Imported',
      itemLabel: 'debit note(s)',
      targetStatus: 'Saved',
      verb: 'Imported',
      worker: async (payload) => {
        const finGstRate =
          payload.taxableAmount > 0
            ? Math.round(
                ((payload.cgstTotal + payload.sgstTotal + payload.igstTotal) /
                  payload.taxableAmount) *
                  100
              )
            : 0
        const { error } = await supabase.rpc('create_debit_note', {
          p_payload: {
            note_date: payload.date,
            vendor_id: payload.vendorId,
            purchase_invoice_id: isValidUuid(payload.purchaseInvoiceId)
              ? payload.purchaseInvoiceId
              : null,
            note_kind: payload.noteKind,
            affects_inventory: payload.affectsInventory,
            reason: payload.reason,
            taxable_amount: payload.taxableAmount,
            gst_rate: [0, 5, 12, 18, 28].includes(finGstRate) ? finGstRate : 0,
            items: payload.items ? serializeItemsForRpc(payload.items) : [],
          },
        })
        if (error) throw error
      },
    })
    onFailedItems?.(res.failedItems)
    return res.updated
  }

  // ---------------------------------------------------------------------------
  // Stock Adjustments
  // ---------------------------------------------------------------------------
  const createStockAdjustment: ERPContextValue['createStockAdjustment'] = (payload) => {
    const temp: StockAdjustment = { ...payload, id: `tmp-${Date.now()}`, adjustmentNumber: 'Saving...' }
    runDbTask('Stock Adjustment', async () => {
      const { data, error } = await supabase.rpc('create_stock_adjustment', {
        p_product_id: payload.productId,
        p_adjustment_type: payload.adjustmentType,
        p_quantity: payload.quantity,
        p_reason: payload.reason,
        p_adjustment_date: payload.date || toISODate(new Date()),
        p_batch_id: isValidUuid(payload.batchId) ? payload.batchId : null,
        p_warehouse_id: isValidUuid(payload.warehouseId) ? payload.warehouseId : null,
      })
      if (error) throw error
      notify('Stock Adjusted', `Recorded ${(data as any)?.adjustment_number}.`)
    })
    return temp
  }

  // ---------------------------------------------------------------------------
  // Receipts & Supplier Payments
  // ---------------------------------------------------------------------------
  const recordCustomerReceipt: ERPContextValue['recordCustomerReceipt'] = (payload) => {
    const temp: ReceiptEntry = {
      id: `tmp-${Date.now()}`,
      receiptNumber: 'Saving...',
      date: payload.date,
      customerId: payload.customerId,
      paymentMode: payload.paymentMode,
      accountName: payload.accountName,
      bankAccountId: payload.bankAccountId,
      amountReceived: payload.amountReceived,
      allocations: payload.allocations,
      unallocatedAmount: Math.max(0, payload.amountReceived - payload.allocations.reduce((s, a) => s + a.allocatedAmount, 0)),
      transactionRef: payload.transactionRef,
      remarks: payload.remarks,
    }
    runDbTask('Record Receipt', async () => {
      const { data, error } = await supabase.rpc('record_customer_receipt', {
        p_customer_id: payload.customerId,
        p_receipt_date: payload.date,
        p_payment_mode: payload.paymentMode,
        p_amount_received: payload.amountReceived,
        p_bank_account_id: isValidUuid(payload.bankAccountId) ? payload.bankAccountId : null,
        p_account_name: payload.accountName || '',
        p_transaction_ref: payload.transactionRef || '',
        p_allocations: payload.allocations.map((a) => ({ invoice_id: a.invoiceId, allocated_amount: a.allocatedAmount })),
        p_remarks: payload.remarks || null,
      })
      if (error) throw error
      notify('Receipt Recorded', `Issued ${(data as any)?.receipt_number}.`)
    })
    return temp
  }

  const recordSupplierPayment: ERPContextValue['recordSupplierPayment'] = (payload) => {
    const temp: SupplierPaymentEntry = {
      id: `tmp-${Date.now()}`,
      voucherNumber: 'Saving...',
      date: payload.date,
      supplierId: payload.supplierId,
      paymentMode: payload.paymentMode,
      accountName: payload.accountName,
      bankAccountId: payload.bankAccountId,
      amountPaid: payload.amountPaid,
      allocations: payload.allocations,
      unallocatedAmount: Math.max(0, payload.amountPaid - payload.allocations.reduce((s, a) => s + a.allocatedAmount, 0)),
      transactionRef: payload.transactionRef,
      remarks: payload.remarks,
    }
    runDbTask('Record Payment', async () => {
      const { data, error } = await supabase.rpc('record_supplier_payment', {
        p_supplier_id: payload.supplierId,
        p_payment_date: payload.date,
        p_payment_mode: payload.paymentMode,
        p_amount_paid: payload.amountPaid,
        p_bank_account_id: isValidUuid(payload.bankAccountId) ? payload.bankAccountId : null,
        p_account_name: payload.accountName || '',
        p_transaction_ref: payload.transactionRef || '',
        p_allocations: payload.allocations.map((a) => ({ purchase_invoice_id: a.purchaseInvoiceId, allocated_amount: a.allocatedAmount })),
        p_remarks: payload.remarks || null,
      })
      if (error) throw error
      notify('Payment Recorded', `Issued ${(data as any)?.voucher_number}.`)
    })
    return temp
  }

  // ---------------------------------------------------------------------------
  // Admin: Users, Roles, Bank Accounts, Settings, Imports, Downloads, Notifications
  // ---------------------------------------------------------------------------
  const addUser: ERPContextValue['addUser'] = (user) => {
    if (!isMainAdmin) {
      notify('Main Admin Only', 'Only Main Admin can create staff users.', 'error')
      return null
    }
    const roleRow = state.roles.find((r) => r.name === user.role)
    if (!roleRow) {
      notify('Role Not Found', 'Select a valid role.', 'error')
      return null
    }
    runDbTask('Create User', async () => {
      const { data, error } = await supabase.functions.invoke('admin-manage-user', {
        body: {
          action: 'create',
          email: user.email,
          password: user.password,
          full_name: user.name,
          employee_id: user.employeeId || null,
          username: user.username || null,
          phone: user.phone || null,
          role_id: roleRow.id,
          department: user.department || '',
          portal_access: user.portalAccess || 'erp',
          status: user.status || 'Active',
          can_edit_own_draft_orders: user.canEditOwnDraftOrders ?? true,
          can_delete_own_draft_orders: user.canDeleteOwnDraftOrders ?? false,
          can_view_outstanding: user.canViewOutstanding ?? true,
          can_apply_discount: user.canApplyDiscount ?? false,
          assigned_customer_ids: user.assignedCustomerIds || [],
        },
      })
      if (error) {
        let details = ''
        const resp = (error as { context?: Response }).context
        if (resp && typeof resp.json === 'function') {
          try {
            const payload = (await resp.clone().json()) as { error?: string; message?: string }
            details = payload?.error || payload?.message || ''
          } catch {
            // ignore JSON parse failure
          }
        }
        throw new Error(details || error.message || 'Failed to invoke admin-manage-user Edge Function.')
      }
      if ((data as any)?.error) throw new Error((data as any).error)
      notify('User Created', `${user.name} added to Supabase Auth & profiles.`)
    })
    return { ...user, id: `tmp-${Date.now()}` }
  }

  const updateUser: ERPContextValue['updateUser'] = (user) => {
    const roleRow = state.roles.find((r) => r.name === user.role)
    runDbTask('Update User', async () => {
      const { error } = await supabase
        .from('profiles')
        .update({
          employee_id: user.employeeId || null,
          username: user.username || null,
          full_name: user.name,
          phone: user.phone || null,
          role_id: roleRow?.id,
          department: user.department || '',
          portal_access: user.portalAccess || 'erp',
          status: user.status,
          can_edit_own_draft_orders: user.canEditOwnDraftOrders ?? true,
          can_delete_own_draft_orders: user.canDeleteOwnDraftOrders ?? false,
          can_view_outstanding: user.canViewOutstanding ?? true,
          can_apply_discount: user.canApplyDiscount ?? false,
        })
        .eq('id', user.id)
      if (error) throw error

      // Sync salesman_customer_assignments
      await supabase.from('salesman_customer_assignments').delete().eq('salesman_user_id', user.id)
      const assigned = (user.assignedCustomerIds || []).filter((id) => isValidUuid(id))
      if (assigned.length > 0) {
        const { error: aErr } = await supabase.from('salesman_customer_assignments').insert(
          assigned.map((cid) => ({
            salesman_user_id: user.id,
            customer_id: cid,
            assigned_by: authUser?.id || null,
          }))
        )
        if (aErr) throw aErr
      }
      notify('User Updated', `${user.name} saved to Supabase.`)
    })
  }

  const addRole: ERPContextValue['addRole'] = (role) => {
    const temp: RoleDefinition = { ...role, id: `tmp-${Date.now()}` }
    runDbTask('Create Role', async () => {
      const { data: created, error } = await supabase
        .from('roles')
        .insert({
          name: role.name,
          description: role.description || '',
          color: role.color || 'blue',
          is_main_admin: false,
          is_system: false,
        })
        .select('id')
        .single()
      if (error || !created) throw error || new Error('Role insert failed')

      if (role.permissions.length > 0) {
        const { error: pErr } = await supabase.from('role_permissions').insert(
          role.permissions.map((p) => ({
            role_id: created.id,
            module_key: p.module,
            label: p.label,
            special_label: p.specialLabel || null,
            can_view: p.view,
            can_add: p.add,
            can_edit: p.edit,
            can_delete: p.delete,
            can_approve: p.approve,
            can_import: p.import,
            can_export: p.export,
            can_print: p.print,
            can_bulk_print: p.bulkPrint,
            can_generate_invoice: p.generateInvoice,
            can_special: p.special,
          }))
        )
        if (pErr) throw pErr
      }
      notify('Role Created', role.name)
    })
    return temp
  }

  const updateRole: ERPContextValue['updateRole'] = (role) => {
    runDbTask('Update Role', async () => {
      const { error } = await supabase
        .from('roles')
        .update({ name: role.name, description: role.description || '', color: role.color })
        .eq('id', role.id)
      if (error) throw error

      const { error: pErr } = await supabase.from('role_permissions').upsert(
        role.permissions.map((p) => ({
          role_id: role.id,
          module_key: p.module,
          label: p.label,
          special_label: p.specialLabel || null,
          can_view: p.view,
          can_add: p.add,
          can_edit: p.edit,
          can_delete: p.delete,
          can_approve: p.approve,
          can_import: p.import,
          can_export: p.export,
          can_print: p.print,
          can_bulk_print: p.bulkPrint,
          can_generate_invoice: p.generateInvoice,
          can_special: p.special,
        })),
        { onConflict: 'role_id,module_key' }
      )
      if (pErr) throw pErr
      notify('Role Permissions Saved', role.name)
    })
  }

  const addBankAccount: ERPContextValue['addBankAccount'] = (account) => {
    const temp: BankAccount = { ...account, id: `tmp-${Date.now()}` }
    runDbTask('Add Bank Account', async () => {
      if (account.isDefault) {
        await supabase.from('bank_accounts').update({ is_default: false }).eq('is_default', true)
      }
      const { error } = await supabase.from('bank_accounts').insert({
        account_name: account.accountName,
        bank_name: account.bankName,
        account_number: account.accountNumber,
        ifsc_code: account.ifscCode,
        branch_name: account.branchName || '',
        account_type: account.accountType || 'Current',
        upi_id: account.upiId || null,
        is_default: account.isDefault,
        status: account.status || 'Active',
      })
      if (error) throw error
      notify('Bank Account Added', account.accountName)
    })
    return temp
  }

  const updateBankAccount: ERPContextValue['updateBankAccount'] = (account) => {
    runDbTask('Update Bank Account', async () => {
      if (account.isDefault) {
        await supabase.from('bank_accounts').update({ is_default: false }).eq('is_default', true).neq('id', account.id)
      }
      const { error } = await supabase
        .from('bank_accounts')
        .update({
          account_name: account.accountName,
          bank_name: account.bankName,
          account_number: account.accountNumber,
          ifsc_code: account.ifscCode,
          branch_name: account.branchName || '',
          account_type: account.accountType,
          upi_id: account.upiId || null,
          is_default: account.isDefault,
          status: account.status,
        })
        .eq('id', account.id)
      if (error) throw error
      notify('Bank Account Updated', account.accountName)
    })
  }

  const toggleBankAccountStatus: ERPContextValue['toggleBankAccountStatus'] = (bankId) => {
    const b = state.bankAccounts.find((x) => x.id === bankId)
    if (!b) return
    const next = b.status === 'Active' ? 'Inactive' : 'Active'
    runDbTask('Toggle Bank Status', async () => {
      const { error } = await supabase.from('bank_accounts').update({ status: next }).eq('id', bankId)
      if (error) throw error
      notify('Bank Status Updated', `${b.accountName} is now ${next}.`)
    })
  }

  const setDefaultBankAccount: ERPContextValue['setDefaultBankAccount'] = (bankId) => {
    runDbTask('Set Default Bank', async () => {
      await supabase.from('bank_accounts').update({ is_default: false }).eq('is_default', true)
      const { error } = await supabase.from('bank_accounts').update({ is_default: true }).eq('id', bankId)
      if (error) throw error
      await supabase.from('organization_settings').update({ default_bank_account_id: bankId }).eq('id', 1)
      notify('Default Bank Updated', 'Selected bank account will appear on GST invoices.')
    })
  }

  const updateCompanySettings: ERPContextValue['updateCompanySettings'] = (patch) => {
    const merged = { ...state.companySettings, ...patch }
    runDbTask('Save Settings', async () => {
      const { error } = await supabase
        .from('organization_settings')
        .update({
          company_name: merged.companyName,
          tagline: merged.tagline,
          branch_name: merged.branchName,
          gstin: merged.gstin,
          pan: merged.pan,
          drug_license_no: merged.drugLicenseNo,
          address: merged.address,
          city: merged.city,
          state: merged.state,
          state_code: merged.stateCode,
          pincode: merged.pincode,
          phone: merged.phone,
          email: merged.email,
          website: merged.website,
          bank_name: merged.bankName,
          bank_account_no: merged.bankAccountNo,
          ifsc_code: merged.ifscCode,
          bank_branch: merged.bankBranch,
          upi_id: merged.upiId,
          invoice_prefix: merged.invoicePrefix,
          order_prefix: merged.orderPrefix,
          surgical_guide_prefix: merged.surgicalGuidePrefix,
          purchase_prefix: merged.purchasePrefix,
          credit_note_prefix: merged.creditNotePrefix,
          debit_note_prefix: merged.debitNotePrefix,
          quote_prefix: merged.quotePrefix,
          po_prefix: merged.poPrefix,
          receipt_prefix: merged.receiptPrefix,
          default_terms: merged.defaultTerms,
          financial_year_start: merged.financialYearStart,
          financial_year_end: merged.financialYearEnd,
          default_gst_rate: merged.defaultGstRate,
          default_uom: merged.defaultUom,
          allow_negative_stock: merged.allowNegativeStock,
          require_approval_before_invoice: merged.requireApprovalBeforeInvoice,
          auto_download_import_errors: merged.autoDownloadImportErrors,
          audit_trail_enabled: merged.auditTrailEnabled,
          updated_by: authUser?.id || null,
        })
        .eq('id', 1)
      if (error) throw error
      notify('Settings Saved', 'Organization configuration updated in Supabase.')
    })
  }

  const recordDownload: ERPContextValue['recordDownload'] = (entry) => {
    const temp: DownloadItem = {
      ...entry,
      id: `tmp-${Date.now()}`,
      generatedAt: nowTimestamp(),
      generatedBy: authUser?.name || 'Staff',
    }
    runDbTask('Save Download Record', async () => {
      let storagePath: string | null = null
      if (entry.payload) {
        const safeName = `${Date.now()}-${entry.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        storagePath = await uploadPrivateFile('exports', safeName, entry.payload, entry.downloadKind === 'text' ? 'text/plain' : 'application/octet-stream')
      }
      const { error } = await supabase.from('downloads').insert({
        file_name: entry.fileName,
        file_type: entry.fileType,
        module: entry.module,
        record_count: entry.recordCount ?? null,
        download_kind: entry.downloadKind,
        storage_path: storagePath,
        generated_by: authUser?.id || null,
        generated_by_name: authUser?.name || 'Staff',
      })
      if (error) throw error
    })
    return temp
  }

  const createImportFeed: ERPContextValue['createImportFeed'] = (feed) => {
    const feedNumber = `IMP-${Date.now().toString().slice(-6)}`
    const temp: ImportFeedItem = {
      ...feed,
      id: feedNumber,
      uploadedAt: nowTimestamp(),
      uploadedBy: authUser?.name || 'Staff',
    }
    runDbTask('Save Import Feed', async () => {
      const { data: created, error } = await supabase
        .from('import_feeds')
        .insert({
          feed_number: feedNumber,
          import_type: feed.importType,
          module_key: feed.moduleKey,
          uploaded_file_name: feed.uploadedFileName,
          uploaded_by: authUser?.id || null,
          uploaded_by_name: authUser?.name || 'Staff',
          total_records: feed.totalRecords,
          successful_records: feed.successfulRecords,
          failed_records: feed.failedRecords,
          status: feed.status,
          notes: feed.notes || null,
          completed_at: new Date().toISOString(),
        })
        .select('id')
        .single()
      if (error || !created) throw error || new Error('Import feed insert failed')

      const allRows = [
        ...(feed.successfulRows || []),
        ...(feed.failedRows || []),
      ]
      if (allRows.length > 0) {
        const CHUNK = 200
        for (let i = 0; i < allRows.length; i += CHUNK) {
          const slice = allRows.slice(i, i + CHUNK)
          await supabase.from('import_feed_rows').insert(
            slice.map((r) => ({
              feed_id: created.id,
              row_number: r.rowNumber,
              status: r.status,
              reason: r.reason || null,
              summary_label: r.summaryLabel || '',
              raw: r.raw || {},
            }))
          )
        }
      }
    })
    return temp
  }

  const updateImportFeedStatus: ERPContextValue['updateImportFeedStatus'] = (id, patch) => {
    if (!isValidUuid(id)) return
    runDbTask('Update Import Feed', async () => {
      const { error } = await supabase
        .from('import_feeds')
        .update({
          status: patch.status,
          successful_records: patch.successfulRecords,
          failed_records: patch.failedRecords,
          notes: patch.notes,
        })
        .eq('id', id)
      if (error) throw error
    })
  }

  const markNotificationRead = (id: string) => {
    runDbTask('Mark Notification Read', async () => {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    })
  }

  const markAllNotificationsRead = () => {
    runDbTask('Mark Notifications Read', async () => {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('is_read', false)
      if (error) throw error
    })
  }

  // Disabled for production DB safety (never reset live Supabase data from browser)
  const resetDemoData = () => {
    notify('Disabled in Production', 'Database reset is disabled because the app is connected to live Supabase.', 'warning')
  }

  // Unused legacy unmounted stubs kept strictly for TypeScript interface compatibility
  const createQuotation: ERPContextValue['createQuotation'] = () => {
    notify('Not Enabled', 'Quotations module is not part of the active ERP.', 'warning')
    throw new Error('Quotations module disabled')
  }
  const convertQuotationToOrder: ERPContextValue['convertQuotationToOrder'] = () => null
  const reserveOrderStock: ERPContextValue['reserveOrderStock'] = (id) => { approveSalesOrder(id) }
  const dispatchSalesOrder: ERPContextValue['dispatchSalesOrder'] = () => ({ ok: false, message: 'Dispatch module not active.' })
  const createSalesInvoice: ERPContextValue['createSalesInvoice'] = () => {
    notify('Use Orders / Surgical Guides', 'Invoices are generated from approved Orders or Surgical Guides.', 'warning')
    throw new Error('Direct invoice creation disabled')
  }
  const duplicateSalesInvoice: ERPContextValue['duplicateSalesInvoice'] = () => null
  const recordSalesReturn: ERPContextValue['recordSalesReturn'] = () => {
    notify('Use Credit Notes', 'Record goods returns via Credit Notes.', 'warning')
    throw new Error('Use Credit Notes')
  }
  const createPurchaseOrder: ERPContextValue['createPurchaseOrder'] = () => {
    throw new Error('Purchase Orders module not active')
  }
  const recordGoodsReceipt: ERPContextValue['recordGoodsReceipt'] = () => {
    throw new Error('GRN module not active')
  }
  const recordPurchaseReturn: ERPContextValue['recordPurchaseReturn'] = () => {
    throw new Error('Use Debit Notes')
  }
  const createStockTransfer: ERPContextValue['createStockTransfer'] = () => ({ ok: false, message: 'Stock transfers module not active.' })
  const addPriceList: ERPContextValue['addPriceList'] = (pl) => ({ ...pl, id: `tmp-${Date.now()}` })
  const updatePriceList: ERPContextValue['updatePriceList'] = () => {}
  const setChannelPriceOverride: ERPContextValue['setChannelPriceOverride'] = () => {}
  const clearChannelPriceOverride: ERPContextValue['clearChannelPriceOverride'] = () => {}

  return (
    <ERPContext.Provider
      value={{
        state,
        toasts,
        activeUser,
        activeRole,
        isMainAdmin,
        authSession,
        authLoading,
        dataLoading,
        authRecoveryMode,
        clearAuthRecoveryMode,
        refreshData,
        loginERP,
        loginSalesman,
        logout,
        requestPasswordReset,
        completePasswordReset,
        changeOwnPassword,
        resetUserPassword,
        getScopedSalesmanCustomers,
        getScopedSalesmanOrders,
        can,
        logAudit,
        recordDownload,
        notify,
        dismissToast,
        bulkProgress,
        setBulkProgress,
        addProduct,
        updateProduct,
        importProducts,
        importCatalogProducts,
        addProductGroup,
        updateProductGroup,
        importProductGroups,
        addProductSubgroup,
        updateProductSubgroup,
        importProductSubgroups,
        addCustomer,
        updateCustomer,
        importCustomers,
        addSupplier,
        updateSupplier,
        importSuppliers,
        addWarehouse,
        createQuotation,
        convertQuotationToOrder,
        createSalesOrder,
        updateSalesOrder,
        deleteDraftSalesOrder,
        approveSalesOrder,
        importSalesOrders,
        reserveOrderStock,
        dispatchSalesOrder,
        convertOrderToInvoice,
        cancelSalesOrder,
        bulkUpdateOrderStatus,
        addSurgicalGuideProduct,
        updateSurgicalGuideProduct,
        importSurgicalGuideProducts,
        createSurgicalGuide,
        updateSurgicalGuide,
        approveSurgicalGuide,
        convertSurgicalGuideToInvoice,
        bulkUpdateSurgicalGuideStatus,
        importSurgicalGuides,
        addBankAccount,
        updateBankAccount,
        toggleBankAccountStatus,
        setDefaultBankAccount,
        createImportFeed,
        updateImportFeedStatus,
        createSalesInvoice,
        duplicateSalesInvoice,
        cancelSalesInvoice,
        bulkUpdateInvoiceStatus,
        recordCustomerReceipt,
        recordSupplierPayment,
        createCreditNote,
        importCreditNotes,
        createDebitNote,
        importDebitNotes,
        recordSalesReturn,
        createPurchaseOrder,
        recordGoodsReceipt,
        createPurchaseInvoice,
        updatePurchaseInvoice,
        reversePurchaseInvoice,
        bulkUpdatePurchaseStatus,
        bulkUpdateCreditNoteStatus,
        bulkUpdateDebitNoteStatus,
        importPurchases,
        recordPurchaseReturn,
        createStockAdjustment,
        createStockTransfer,
        addUser,
        updateUser,
        addRole,
        updateRole,
        addPriceList,
        updatePriceList,
        setChannelPriceOverride,
        clearChannelPriceOverride,
        updateCompanySettings,
        markNotificationRead,
        markAllNotificationsRead,
        resetDemoData,
      }}
    >
      {children}
    </ERPContext.Provider>
  )
}

export function useERP() {
  const ctx = useContext(ERPContext)
  if (!ctx) throw new Error('useERP must be used within ERPProvider')
  return ctx
}
