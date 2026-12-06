import React, { createContext, useContext, useEffect, useState } from 'react'
import type {
  AppUser,
  CompanySettings,
  CreditNote,
  Customer,
  ERPState,
  GoodsReceiptNote,
  LineItemBase,
  PaymentAllocation,
  PaymentMode,
  PriceList,
  Product,
  ProductBatch,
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
  StockLedgerEntry,
  StockTransfer,
  Supplier,
  SupplierPaymentEntry,
  Warehouse,
} from '@/types/erp'
import { buildSeedState, INITIAL_CHANNEL_PRICE_OVERRIDES, INITIAL_ROLES } from '@/data/seed'
import {
  calculateDocumentTotals,
  getExpiryStatus,
  getInvoiceStatusComputed,
  getNextDocNumber,
  round2,
  suggestFEFOBatches,
} from '@/lib/erp-engine'
import { addDaysISO, toISODate } from '@/lib/formatters'

const STORAGE_KEY = 'fredna_dental_erp_demo_v3'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  type: 'success' | 'error' | 'info' | 'warning'
}

interface ERPContextValue {
  state: ERPState
  toasts: ToastMessage[]
  notify: (title: string, description?: string, type?: ToastMessage['type']) => void
  dismissToast: (id: string) => void

  // Products
  addProduct: (product: Omit<Product, 'id'>) => Product
  updateProduct: (product: Product) => void
  importProducts: (products: Array<Omit<Product, 'id'>>) => number

  // Parties & Masters
  addCustomer: (customer: Omit<Customer, 'id'>) => Customer
  updateCustomer: (customer: Customer) => void
  addSupplier: (supplier: Omit<Supplier, 'id'>) => Supplier
  updateSupplier: (supplier: Supplier) => void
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
    status: SalesOrderStatus
    notes?: string
  }) => SalesOrder
  reserveOrderStock: (orderId: string) => void
  dispatchSalesOrder: (
    orderId: string,
    batchAllocations?: Record<string, { batchId: string; batchNumber: string }>
  ) => { ok: boolean; message: string }
  convertOrderToInvoice: (orderId: string) => SalesInvoice | null
  cancelSalesOrder: (orderId: string) => void

  // Sales Invoices
  createSalesInvoice: (payload: {
    customerId: string
    invoiceDate: string
    dueDate: string
    paymentTerms: string
    placeOfSupply: string
    placeOfSupplyCode: string
    salesperson: string
    orderReference?: string
    dispatchReference?: string
    items: LineItemBase[]
    notes?: string
    deductStock?: boolean
  }) => SalesInvoice
  duplicateSalesInvoice: (invoiceId: string) => SalesInvoice | null
  cancelSalesInvoice: (invoiceId: string) => void

  // Receipts & Payments
  recordCustomerReceipt: (payload: {
    customerId: string
    date: string
    paymentMode: PaymentMode
    accountName: string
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
    amountPaid: number
    allocations: Array<{ purchaseInvoiceId: string; billNumber: string; allocatedAmount: number }>
    transactionRef: string
    remarks?: string
  }) => SupplierPaymentEntry

  // Sales Returns
  recordSalesReturn: (payload: {
    originalInvoiceId: string
    returnDate: string
    reason: string
    condition: 'Resalable' | 'Damaged' | 'Expired'
    items: Array<LineItemBase & { resalable: boolean }>
  }) => SalesReturn

  // Purchase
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
  }) => PurchaseInvoice
  recordPurchaseReturn: (payload: {
    purchaseInvoiceId: string
    date: string
    reason: string
    items: LineItemBase[]
  }) => PurchaseReturn

  // Inventory Operations
  createStockAdjustment: (payload: Omit<StockAdjustment, 'id' | 'adjustmentNumber'>) => StockAdjustment
  createStockTransfer: (payload: Omit<StockTransfer, 'id' | 'transferNumber' | 'status'>) => {
    ok: boolean
    message: string
  }

  // Admin: Users, Roles & Channel Pricing
  addUser: (user: Omit<AppUser, 'id'>) => AppUser
  updateUser: (user: AppUser) => void
  addRole: (role: Omit<RoleDefinition, 'id'>) => RoleDefinition
  updateRole: (role: RoleDefinition) => void
  addPriceList: (priceList: Omit<PriceList, 'id'>) => PriceList
  updatePriceList: (priceList: PriceList) => void
  setChannelPriceOverride: (priceListId: string, productId: string, rate: number) => void
  clearChannelPriceOverride: (priceListId: string, productId: string) => void

  // Settings & Notifications
  updateCompanySettings: (patch: Partial<CompanySettings>) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  resetDemoData: () => void
}

const ERPContext = createContext<ERPContextValue | null>(null)

function loadInitialState(): ERPState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as ERPState
      if (parsed && Array.isArray(parsed.products) && parsed.products.length > 0) {
        return {
          ...parsed,
          roles: Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : INITIAL_ROLES,
          channelPriceOverrides: parsed.channelPriceOverrides ?? INITIAL_CHANNEL_PRICE_OVERRIDES,
        }
      }
    }
  } catch {
    // Fallback to clean seed
  }
  return buildSeedState()
}

export function ERPProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ERPState>(loadInitialState)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore quota errors
    }
  }, [state])

  const notify = (title: string, description?: string, type: ToastMessage['type'] = 'success') => {
    const id = `T-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev, { id, title, description, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4500)
  }

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  const addProduct = (product: Omit<Product, 'id'>): Product => {
    const created: Product = { ...product, id: `PROD-${Date.now().toString().slice(-5)}` }
    setState((prev) => ({
      ...prev,
      products: [created, ...prev.products],
      stockLedger:
        created.currentStock > 0
          ? [
              {
                id: `SL-${Date.now()}`,
                date: toISODate(),
                productId: created.id,
                warehouseId: created.defaultWarehouseId,
                type: 'Opening Stock',
                referenceNumber: 'NEW-SKU-OPEN',
                qtyIn: created.currentStock,
                qtyOut: 0,
                runningBalance: created.currentStock,
                unitCost: created.purchasePrice,
                remarks: 'Initial product opening stock',
              },
              ...prev.stockLedger,
            ]
          : prev.stockLedger,
    }))
    notify('Product Added', `${created.name} (${created.sku}) added to Product Master.`)
    return created
  }

  const updateProduct = (product: Product) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === product.id ? product : p)),
    }))
    notify('Product Updated', `${product.name} saved successfully.`)
  }

  const importProducts = (rows: Array<Omit<Product, 'id'>>) => {
    const newItems: Product[] = rows.map((r, i) => ({
      ...r,
      id: `PROD-IMP-${Date.now()}-${i}`,
    }))
    setState((prev) => ({
      ...prev,
      products: [...newItems, ...prev.products],
    }))
    notify('Excel Import Complete', `${newItems.length} dental products imported into Product Master.`)
    return newItems.length
  }

  const addCustomer = (customer: Omit<Customer, 'id'>): Customer => {
    const created: Customer = { ...customer, id: `CUST-${Date.now().toString().slice(-5)}` }
    setState((prev) => ({ ...prev, customers: [created, ...prev.customers] }))
    notify('Customer Created', `${created.name} added to Customer Master.`)
    return created
  }

  const updateCustomer = (customer: Customer) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customer.id ? customer : c)),
    }))
    notify('Customer Updated', `${customer.name} updated.`)
  }

  const addSupplier = (supplier: Omit<Supplier, 'id'>): Supplier => {
    const created: Supplier = { ...supplier, id: `SUP-${Date.now().toString().slice(-5)}` }
    setState((prev) => ({ ...prev, suppliers: [created, ...prev.suppliers] }))
    notify('Supplier Added', `${created.name} added to Supplier Master.`)
    return created
  }

  const updateSupplier = (supplier: Supplier) => {
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === supplier.id ? supplier : s)),
    }))
    notify('Supplier Updated', `${supplier.name} updated.`)
  }

  const addWarehouse = (warehouse: Omit<Warehouse, 'id'>): Warehouse => {
    const created: Warehouse = { ...warehouse, id: `WH-${Date.now().toString().slice(-4)}` }
    setState((prev) => ({ ...prev, warehouses: [...prev.warehouses, created] }))
    notify('Warehouse Added', `${created.name} added.`)
    return created
  }

  const createQuotation: ERPContextValue['createQuotation'] = (payload) => {
    const totals = calculateDocumentTotals(payload.items)
    const quoteNumber = getNextDocNumber(
      state.companySettings.quotePrefix,
      state.quotations.map((q) => q.quoteNumber)
    )
    const created: Quotation = {
      id: `QT-${Date.now().toString().slice(-5)}`,
      quoteNumber,
      quoteDate: payload.quoteDate,
      validUntil: payload.validUntil,
      customerId: payload.customerId,
      salesperson: payload.salesperson,
      status: 'Sent',
      items: payload.items,
      ...totals,
      notes: payload.notes,
    }
    setState((prev) => ({ ...prev, quotations: [created, ...prev.quotations] }))
    notify('Quotation Created', `${created.quoteNumber} created for customer.`)
    return created
  }

  const convertQuotationToOrder = (quoteId: string): SalesOrder | null => {
    const quote = state.quotations.find((q) => q.id === quoteId)
    if (!quote) return null
    const order = createSalesOrder({
      customerId: quote.customerId,
      orderDate: toISODate(),
      expectedDeliveryDate: addDaysISO(toISODate(), 3),
      salesperson: quote.salesperson,
      items: quote.items,
      status: 'Confirmed',
      notes: `Converted from Quotation ${quote.quoteNumber}`,
    })
    setState((prev) => ({
      ...prev,
      quotations: prev.quotations.map((q) =>
        q.id === quoteId ? { ...q, status: 'Converted', convertedOrderId: order.id } : q
      ),
    }))
    return order
  }

  const createSalesOrder: ERPContextValue['createSalesOrder'] = (payload) => {
    const totals = calculateDocumentTotals(payload.items)
    const orderNumber = getNextDocNumber(
      state.companySettings.orderPrefix,
      state.salesOrders.map((o) => o.orderNumber)
    )
    const shouldReserve = payload.status !== 'Draft' && payload.status !== 'Cancelled'
    const created: SalesOrder = {
      id: `SO-${Date.now().toString().slice(-6)}`,
      orderNumber,
      orderDate: payload.orderDate,
      expectedDeliveryDate: payload.expectedDeliveryDate,
      customerId: payload.customerId,
      salesperson: payload.salesperson,
      status: payload.status,
      items: payload.items,
      ...totals,
      stockReserved: shouldReserve,
      notes: payload.notes,
    }

    setState((prev) => {
      const nextProducts = shouldReserve
        ? prev.products.map((p) => {
            const orderedQty = payload.items
              .filter((it) => it.productId === p.id)
              .reduce((s, it) => s + it.qty, 0)
            return orderedQty > 0 ? { ...p, reservedStock: p.reservedStock + orderedQty } : p
          })
        : prev.products

      return {
        ...prev,
        products: nextProducts,
        salesOrders: [created, ...prev.salesOrders],
      }
    })
    notify('Sales Order Saved', `${created.orderNumber} (${created.status}) created.`)
    return created
  }

  const reserveOrderStock = (orderId: string) => {
    const target = state.salesOrders.find((o) => o.id === orderId)
    if (!target || target.stockReserved) return
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        const qty = target.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
        return qty > 0 ? { ...p, reservedStock: p.reservedStock + qty } : p
      }),
      salesOrders: prev.salesOrders.map((o) =>
        o.id === orderId
          ? { ...o, stockReserved: true, status: o.status === 'Draft' ? 'Confirmed' : o.status }
          : o
      ),
    }))
    notify('Stock Reserved', `Inventory reserved for ${target.orderNumber}.`)
  }

  const dispatchSalesOrder: ERPContextValue['dispatchSalesOrder'] = (orderId, batchAllocations) => {
    const order = state.salesOrders.find((o) => o.id === orderId)
    if (!order) return { ok: false, message: 'Sales order not found.' }
    if (order.status === 'Dispatched' || order.status === 'Invoiced' || order.status === 'Completed') {
      return { ok: false, message: 'Order is already dispatched.' }
    }

    // Validate selected batches are NOT expired
    if (batchAllocations) {
      for (const item of order.items) {
        const chosen = batchAllocations[item.id]
        if (chosen) {
          const batch = state.batches.find((b) => b.id === chosen.batchId)
          if (batch && getExpiryStatus(batch.expiryDate).status === 'Expired') {
            notify('Dispatch Blocked', `Batch ${batch.batchNumber} is expired and cannot be dispatched.`, 'error')
            return { ok: false, message: `Batch ${batch.batchNumber} is expired.` }
          }
          if (batch && batch.qtyAvailable < item.qty) {
            notify('Insufficient Batch Qty', `Batch ${batch.batchNumber} only has ${batch.qtyAvailable} available.`, 'error')
            return { ok: false, message: `Insufficient stock in batch ${batch.batchNumber}.` }
          }
        }
      }
    }

    const challanNo = order.deliveryChallanNumber || `DC-26-${1050 + state.salesOrders.length}`
    const today = toISODate()

    setState((prev) => {
      const updatedBatches = [...prev.batches]
      const newLedgerEntries: StockLedgerEntry[] = []

      const updatedItems = order.items.map((item) => {
        let chosenBatchId = batchAllocations?.[item.id]?.batchId || item.batchId
        let chosenBatchNo = batchAllocations?.[item.id]?.batchNumber || item.batchNumber

        if (!chosenBatchId) {
          const fefo = suggestFEFOBatches(item.productId, item.qty, updatedBatches)
          if (fefo.length > 0) {
            chosenBatchId = fefo[0].batch.id
            chosenBatchNo = fefo[0].batch.batchNumber
          }
        }

        if (chosenBatchId) {
          const bIdx = updatedBatches.findIndex((b) => b.id === chosenBatchId)
          if (bIdx >= 0) {
            updatedBatches[bIdx] = {
              ...updatedBatches[bIdx],
              qtyAvailable: Math.max(0, updatedBatches[bIdx].qtyAvailable - item.qty),
            }
          }
        }

        const prod = prev.products.find((p) => p.id === item.productId)
        const nextBalance = Math.max(0, (prod?.currentStock || 0) - item.qty)
        newLedgerEntries.push({
          id: `SL-${Date.now()}-${item.id}`,
          date: today,
          productId: item.productId,
          batchId: chosenBatchId,
          batchNumber: chosenBatchNo,
          warehouseId: prod?.defaultWarehouseId || 'WH-MUM',
          type: 'Sales Dispatch',
          referenceNumber: challanNo,
          qtyIn: 0,
          qtyOut: item.qty,
          runningBalance: nextBalance,
          unitCost: prod?.purchasePrice || item.rate,
          remarks: `Dispatched against ${order.orderNumber}`,
        })

        return { ...item, batchId: chosenBatchId, batchNumber: chosenBatchNo }
      })

      const updatedProducts = prev.products.map((p) => {
        const outQty = order.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
        if (outQty <= 0) return p
        return {
          ...p,
          currentStock: Math.max(0, p.currentStock - outQty),
          reservedStock: order.stockReserved ? Math.max(0, p.reservedStock - outQty) : p.reservedStock,
        }
      })

      return {
        ...prev,
        products: updatedProducts,
        batches: updatedBatches,
        stockLedger: [...newLedgerEntries, ...prev.stockLedger],
        salesOrders: prev.salesOrders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                items: updatedItems,
                status: 'Dispatched',
                stockReserved: false,
                deliveryChallanNumber: challanNo,
                dispatchDate: today,
              }
            : o
        ),
      }
    })

    notify('Order Dispatched', `${order.orderNumber} dispatched via Challan ${challanNo} using FEFO batches.`)
    return { ok: true, message: `Dispatched with Challan ${challanNo}` }
  }

  const createSalesInvoice: ERPContextValue['createSalesInvoice'] = (payload) => {
    const totals = calculateDocumentTotals(payload.items)
    const invoiceNumber = getNextDocNumber(
      state.companySettings.invoicePrefix,
      state.salesInvoices.map((i) => i.invoiceNumber)
    )
    const created: SalesInvoice = {
      id: `INV-${Date.now().toString().slice(-6)}`,
      invoiceNumber,
      invoiceDate: payload.invoiceDate,
      dueDate: payload.dueDate,
      customerId: payload.customerId,
      placeOfSupply: payload.placeOfSupply,
      placeOfSupplyCode: payload.placeOfSupplyCode,
      paymentTerms: payload.paymentTerms,
      orderReference: payload.orderReference,
      dispatchReference: payload.dispatchReference,
      salesperson: payload.salesperson,
      items: payload.items,
      ...totals,
      paidAmount: 0,
      status: 'Unpaid',
      notes: payload.notes,
    }

    setState((prev) => {
      let nextProducts = prev.products
      let nextBatches = [...prev.batches]
      const newLedger: StockLedgerEntry[] = []

      if (payload.deductStock) {
        nextProducts = prev.products.map((p) => {
          const outQty = payload.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
          if (outQty <= 0) return p
          const nextStock = Math.max(0, p.currentStock - outQty)
          newLedger.push({
            id: `SL-INV-${Date.now()}-${p.id}`,
            date: payload.invoiceDate,
            productId: p.id,
            warehouseId: p.defaultWarehouseId,
            type: 'Sales Dispatch',
            referenceNumber: invoiceNumber,
            qtyIn: 0,
            qtyOut: outQty,
            runningBalance: nextStock,
            unitCost: p.purchasePrice,
            remarks: `Direct GST Invoice ${invoiceNumber}`,
          })
          return { ...p, currentStock: nextStock }
        })

        payload.items.forEach((it) => {
          const fefo = suggestFEFOBatches(it.productId, it.qty, nextBatches)
          fefo.forEach((f) => {
            nextBatches = nextBatches.map((b) =>
              b.id === f.batch.id ? { ...b, qtyAvailable: Math.max(0, b.qtyAvailable - f.allocateQty) } : b
            )
          })
        })
      }

      return {
        ...prev,
        products: nextProducts,
        batches: nextBatches,
        stockLedger: [...newLedger, ...prev.stockLedger],
        salesInvoices: [created, ...prev.salesInvoices],
      }
    })

    notify('GST Invoice Generated', `Invoice ${created.invoiceNumber} created successfully.`)
    return created
  }

  const convertOrderToInvoice = (orderId: string): SalesInvoice | null => {
    const order = state.salesOrders.find((o) => o.id === orderId)
    if (!order) return null
    if (order.invoiceId) {
      return state.salesInvoices.find((i) => i.id === order.invoiceId) || null
    }
    const cust = state.customers.find((c) => c.id === order.customerId)
    const shouldDeductStock = order.status !== 'Dispatched'
    const invDate = toISODate()
    const dueDate = addDaysISO(invDate, cust?.creditDays ?? 30)

    const invoice = createSalesInvoice({
      customerId: order.customerId,
      invoiceDate: invDate,
      dueDate,
      paymentTerms: `Net ${cust?.creditDays ?? 30} Days`,
      placeOfSupply: cust?.state || 'Maharashtra',
      placeOfSupplyCode: cust?.stateCode || '27',
      salesperson: order.salesperson,
      orderReference: order.orderNumber,
      dispatchReference: order.deliveryChallanNumber || `DC-${order.orderNumber}`,
      items: order.items,
      notes: order.notes,
      deductStock: shouldDeductStock,
    })

    setState((prev) => ({
      ...prev,
      products: order.stockReserved
        ? prev.products.map((p) => {
            const qty = order.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
            return qty > 0 ? { ...p, reservedStock: Math.max(0, p.reservedStock - qty) } : p
          })
        : prev.products,
      salesOrders: prev.salesOrders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Invoiced',
              stockReserved: false,
              invoiceId: invoice.id,
              deliveryChallanNumber: o.deliveryChallanNumber || `DC-${o.orderNumber}`,
            }
          : o
      ),
    }))

    return invoice
  }

  const cancelSalesOrder = (orderId: string) => {
    const order = state.salesOrders.find((o) => o.id === orderId)
    if (!order) return
    setState((prev) => ({
      ...prev,
      products: order.stockReserved
        ? prev.products.map((p) => {
            const qty = order.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
            return qty > 0 ? { ...p, reservedStock: Math.max(0, p.reservedStock - qty) } : p
          })
        : prev.products,
      salesOrders: prev.salesOrders.map((o) =>
        o.id === orderId ? { ...o, status: 'Cancelled', stockReserved: false } : o
      ),
    }))
    notify('Order Cancelled', `${order.orderNumber} cancelled and reserved stock released.`, 'warning')
  }

  const duplicateSalesInvoice = (invoiceId: string): SalesInvoice | null => {
    const orig = state.salesInvoices.find((i) => i.id === invoiceId)
    if (!orig) return null
    const invDate = toISODate()
    const cust = state.customers.find((c) => c.id === orig.customerId)
    return createSalesInvoice({
      customerId: orig.customerId,
      invoiceDate: invDate,
      dueDate: addDaysISO(invDate, cust?.creditDays ?? 30),
      paymentTerms: orig.paymentTerms,
      placeOfSupply: orig.placeOfSupply,
      placeOfSupplyCode: orig.placeOfSupplyCode,
      salesperson: orig.salesperson,
      items: orig.items.map((it, idx) => ({ ...it, id: `DUP-${Date.now()}-${idx}` })),
      notes: `Duplicated from ${orig.invoiceNumber}`,
      deductStock: true,
    })
  }

  const cancelSalesInvoice = (invoiceId: string) => {
    const inv = state.salesInvoices.find((i) => i.id === invoiceId)
    if (!inv) return
    setState((prev) => ({
      ...prev,
      salesInvoices: prev.salesInvoices.map((i) => (i.id === invoiceId ? { ...i, status: 'Cancelled' } : i)),
    }))
    notify('Invoice Cancelled', `Invoice ${inv.invoiceNumber} marked as Cancelled.`, 'warning')
  }

  const recordCustomerReceipt: ERPContextValue['recordCustomerReceipt'] = (payload) => {
    const receiptNumber = getNextDocNumber(
      state.companySettings.receiptPrefix,
      state.receipts.map((r) => r.receiptNumber)
    )
    const allocatedSum = round2(payload.allocations.reduce((s, a) => s + a.allocatedAmount, 0))
    const unallocatedAmount = Math.max(0, round2(payload.amountReceived - allocatedSum))

    const created: ReceiptEntry = {
      id: `RCP-${Date.now().toString().slice(-6)}`,
      receiptNumber,
      date: payload.date,
      customerId: payload.customerId,
      paymentMode: payload.paymentMode,
      accountName: payload.accountName,
      amountReceived: payload.amountReceived,
      allocations: payload.allocations,
      unallocatedAmount,
      transactionRef: payload.transactionRef,
      remarks: payload.remarks,
    }

    setState((prev) => {
      const allocMap = new Map(payload.allocations.map((a) => [a.invoiceId, a.allocatedAmount]))
      const updatedInvoices = prev.salesInvoices.map((inv) => {
        const addAmt = allocMap.get(inv.id)
        if (!addAmt) return inv
        const nextPaid = round2(Math.min(inv.grandTotal, inv.paidAmount + addAmt))
        const updated: SalesInvoice = { ...inv, paidAmount: nextPaid }
        updated.status = getInvoiceStatusComputed(updated)
        return updated
      })

      return {
        ...prev,
        salesInvoices: updatedInvoices,
        receipts: [created, ...prev.receipts],
      }
    })

    notify('Receipt Recorded', `${created.receiptNumber} recorded and customer ledger updated.`)
    return created
  }

  const recordSupplierPayment: ERPContextValue['recordSupplierPayment'] = (payload) => {
    const voucherNumber = getNextDocNumber(
      'PAY-26-',
      state.supplierPayments.map((p) => p.voucherNumber)
    )
    const allocatedSum = round2(payload.allocations.reduce((s, a) => s + a.allocatedAmount, 0))
    const created: SupplierPaymentEntry = {
      id: `SPAY-${Date.now().toString().slice(-6)}`,
      voucherNumber,
      date: payload.date,
      supplierId: payload.supplierId,
      paymentMode: payload.paymentMode,
      accountName: payload.accountName,
      amountPaid: payload.amountPaid,
      allocations: payload.allocations,
      unallocatedAmount: Math.max(0, round2(payload.amountPaid - allocatedSum)),
      transactionRef: payload.transactionRef,
      remarks: payload.remarks,
    }

    setState((prev) => {
      const allocMap = new Map(payload.allocations.map((a) => [a.purchaseInvoiceId, a.allocatedAmount]))
      const updatedBills = prev.purchaseInvoices.map((pi) => {
        const addAmt = allocMap.get(pi.id)
        if (!addAmt) return pi
        const nextPaid = round2(Math.min(pi.grandTotal, pi.paidAmount + addAmt))
        const status: PurchaseInvoice['status'] =
          nextPaid >= pi.grandTotal ? 'Paid' : nextPaid > 0 ? 'Partially Paid' : pi.status
        return { ...pi, paidAmount: nextPaid, status }
      })
      return {
        ...prev,
        purchaseInvoices: updatedBills,
        supplierPayments: [created, ...prev.supplierPayments],
      }
    })
    notify('Supplier Payment Saved', `${created.voucherNumber} posted to Supplier Ledger.`)
    return created
  }

  const recordSalesReturn: ERPContextValue['recordSalesReturn'] = (payload) => {
    const origInv = state.salesInvoices.find((i) => i.id === payload.originalInvoiceId)
    const totals = calculateDocumentTotals(payload.items)
    const returnNumber = getNextDocNumber(
      'SR-26-',
      state.salesReturns.map((r) => r.returnNumber)
    )
    const creditNoteNumber = getNextDocNumber(
      'CN-26-',
      state.creditNotes.map((c) => c.creditNoteNumber)
    )
    const srId = `SR-${Date.now().toString().slice(-6)}`
    const cnId = `CN-${Date.now().toString().slice(-6)}`
    const gstTotal = round2(totals.cgstTotal + totals.sgstTotal + totals.igstTotal)

    const salesReturn: SalesReturn = {
      id: srId,
      returnNumber,
      returnDate: payload.returnDate,
      originalInvoiceId: payload.originalInvoiceId,
      originalInvoiceNumber: origInv?.invoiceNumber || '',
      customerId: origInv?.customerId || '',
      reason: payload.reason,
      condition: payload.condition,
      items: payload.items,
      taxableAmount: totals.taxableAmount,
      gstTotal,
      totalAmount: totals.grandTotal,
      creditNoteId: cnId,
      creditNoteNumber,
    }

    const creditNote: CreditNote = {
      id: cnId,
      creditNoteNumber,
      date: payload.returnDate,
      customerId: origInv?.customerId || '',
      invoiceId: payload.originalInvoiceId,
      invoiceNumber: origInv?.invoiceNumber || '',
      salesReturnId: srId,
      reason: `${payload.condition} Return: ${payload.reason}`,
      taxableAmount: totals.taxableAmount,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      totalAmount: totals.grandTotal,
      adjustedAmount: totals.grandTotal,
      status: 'Adjusted',
    }

    setState((prev) => {
      const resalableItems = payload.items.filter((it) => it.resalable && payload.condition === 'Resalable')
      let nextProducts = prev.products
      const newLedger: StockLedgerEntry[] = []

      if (resalableItems.length > 0) {
        nextProducts = prev.products.map((p) => {
          const inQty = resalableItems.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
          if (inQty <= 0) return p
          const nextBal = p.currentStock + inQty
          newLedger.push({
            id: `SL-SR-${Date.now()}-${p.id}`,
            date: payload.returnDate,
            productId: p.id,
            warehouseId: p.defaultWarehouseId,
            type: 'Sales Return',
            referenceNumber: returnNumber,
            qtyIn: inQty,
            qtyOut: 0,
            runningBalance: nextBal,
            unitCost: p.purchasePrice,
            remarks: `Resalable return against ${origInv?.invoiceNumber || ''}`,
          })
          return { ...p, currentStock: nextBal }
        })
      }

      return {
        ...prev,
        products: nextProducts,
        stockLedger: [...newLedger, ...prev.stockLedger],
        salesReturns: [salesReturn, ...prev.salesReturns],
        creditNotes: [creditNote, ...prev.creditNotes],
      }
    })

    notify(
      'Sales Return & Credit Note Created',
      `${creditNoteNumber} issued (${payload.condition === 'Resalable' ? 'Stock restored' : 'Non-resalable: stock not restored'}).`
    )
    return salesReturn
  }

  const createPurchaseOrder: ERPContextValue['createPurchaseOrder'] = (payload) => {
    const totals = calculateDocumentTotals(payload.items)
    const poNumber = getNextDocNumber(
      state.companySettings.poPrefix,
      state.purchaseOrders.map((p) => p.poNumber)
    )
    const created: PurchaseOrder = {
      id: `PO-${Date.now().toString().slice(-6)}`,
      poNumber,
      poDate: payload.poDate,
      expectedDate: payload.expectedDate,
      supplierId: payload.supplierId,
      warehouseId: payload.warehouseId,
      status: 'Sent',
      items: payload.items.map((it) => ({ ...it, receivedQty: 0 })),
      subtotal: totals.subtotal,
      taxableAmount: totals.taxableAmount,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      grandTotal: totals.grandTotal,
      notes: payload.notes,
    }
    setState((prev) => ({ ...prev, purchaseOrders: [created, ...prev.purchaseOrders] }))
    notify('Purchase Order Created', `${created.poNumber} sent to supplier.`)
    return created
  }

  const recordGoodsReceipt: ERPContextValue['recordGoodsReceipt'] = (payload) => {
    const grnNumber = getNextDocNumber(
      'GRN-26-',
      state.grns.map((g) => g.grnNumber)
    )
    const totalValue = round2(
      payload.items.reduce((s, it) => s + it.qtyReceived * it.purchaseCost * (1 + it.gstRate / 100), 0)
    )
    const po = payload.poId ? state.purchaseOrders.find((p) => p.id === payload.poId) : undefined

    const grn: GoodsReceiptNote = {
      id: `GRN-${Date.now().toString().slice(-6)}`,
      grnNumber,
      grnDate: payload.grnDate,
      poId: payload.poId,
      poNumber: po?.poNumber,
      supplierId: payload.supplierId,
      warehouseId: payload.warehouseId,
      supplierChallanNo: payload.supplierChallanNo,
      items: payload.items,
      totalValue,
      remarks: payload.remarks,
    }

    setState((prev) => {
      const newBatches: ProductBatch[] = payload.items.map((it, idx) => ({
        id: `BAT-${Date.now()}-${idx}`,
        batchNumber: it.batchNumber,
        productId: it.productId,
        supplierId: payload.supplierId,
        warehouseId: payload.warehouseId,
        purchaseDate: payload.grnDate,
        mfgDate: it.mfgDate,
        expiryDate: it.expiryDate,
        qtyReceived: it.qtyReceived,
        qtyAvailable: it.qtyReceived,
        qtyReserved: 0,
        purchaseCost: it.purchaseCost,
        grnNumber,
      }))

      const newLedger: StockLedgerEntry[] = []
      const nextProducts = prev.products.map((p) => {
        const recQty = payload.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qtyReceived, 0)
        if (recQty <= 0) return p
        const nextStock = p.currentStock + recQty
        const firstIt = payload.items.find((i) => i.productId === p.id)
        newLedger.push({
          id: `SL-GRN-${Date.now()}-${p.id}`,
          date: payload.grnDate,
          productId: p.id,
          batchNumber: firstIt?.batchNumber,
          warehouseId: payload.warehouseId,
          type: 'Purchase Receipt',
          referenceNumber: grnNumber,
          qtyIn: recQty,
          qtyOut: 0,
          runningBalance: nextStock,
          unitCost: firstIt?.purchaseCost || p.purchasePrice,
          remarks: `GRN against ${po?.poNumber || payload.supplierChallanNo}`,
        })
        return { ...p, currentStock: nextStock }
      })

      const updatedPOs = payload.poId
        ? prev.purchaseOrders.map((p) => (p.id === payload.poId ? { ...p, status: 'Received' as const } : p))
        : prev.purchaseOrders

      return {
        ...prev,
        products: nextProducts,
        batches: [...newBatches, ...prev.batches],
        stockLedger: [...newLedger, ...prev.stockLedger],
        purchaseOrders: updatedPOs,
        grns: [grn, ...prev.grns],
      }
    })

    notify('Goods Receipt Confirmed', `${grnNumber} received. Inventory & batches updated automatically.`)
    return grn
  }

  const createPurchaseInvoice: ERPContextValue['createPurchaseInvoice'] = (payload) => {
    const totals = calculateDocumentTotals(payload.items)
    const billNumber = getNextDocNumber(
      'PB-26-',
      state.purchaseInvoices.map((p) => p.billNumber)
    )
    const created: PurchaseInvoice = {
      id: `PINV-${Date.now().toString().slice(-6)}`,
      billNumber,
      supplierInvoiceNumber: payload.supplierInvoiceNumber,
      billDate: payload.billDate,
      dueDate: payload.dueDate,
      supplierId: payload.supplierId,
      grnReference: payload.grnReference,
      items: payload.items,
      taxableAmount: totals.taxableAmount,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      grandTotal: totals.grandTotal,
      paidAmount: 0,
      status: 'Unpaid',
    }
    setState((prev) => ({ ...prev, purchaseInvoices: [created, ...prev.purchaseInvoices] }))
    notify('Purchase Invoice Saved', `${created.billNumber} recorded in Purchase Register.`)
    return created
  }

  const recordPurchaseReturn: ERPContextValue['recordPurchaseReturn'] = (payload) => {
    const pi = state.purchaseInvoices.find((p) => p.id === payload.purchaseInvoiceId)
    const totals = calculateDocumentTotals(payload.items)
    const debitNoteNumber = getNextDocNumber(
      'DN-26-',
      state.purchaseReturns.map((p) => p.debitNoteNumber)
    )
    const created: PurchaseReturn = {
      id: `PR-${Date.now().toString().slice(-6)}`,
      debitNoteNumber,
      date: payload.date,
      purchaseInvoiceId: payload.purchaseInvoiceId,
      supplierInvoiceNumber: pi?.supplierInvoiceNumber || '',
      supplierId: pi?.supplierId || '',
      reason: payload.reason,
      items: payload.items,
      taxableAmount: totals.taxableAmount,
      gstTotal: round2(totals.cgstTotal + totals.sgstTotal + totals.igstTotal),
      totalAmount: totals.grandTotal,
    }
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        const retQty = payload.items.filter((i) => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
        return retQty > 0 ? { ...p, currentStock: Math.max(0, p.currentStock - retQty) } : p
      }),
      purchaseReturns: [created, ...prev.purchaseReturns],
    }))
    notify('Purchase Return Recorded', `Debit Note ${debitNoteNumber} issued.`)
    return created
  }

  const createStockAdjustment: ERPContextValue['createStockAdjustment'] = (payload) => {
    const adjustmentNumber = getNextDocNumber(
      'ADJ-26-',
      state.stockAdjustments.map((a) => a.adjustmentNumber)
    )
    const created: StockAdjustment = {
      ...payload,
      id: `ADJ-${Date.now().toString().slice(-6)}`,
      adjustmentNumber,
    }

    setState((prev) => {
      const isIncrease = payload.adjustmentType === 'Increase'
      const prod = prev.products.find((p) => p.id === payload.productId)
      const nextStock = Math.max(
        0,
        (prod?.currentStock || 0) + (isIncrease ? payload.quantity : -payload.quantity)
      )

      const ledgerEntry: StockLedgerEntry = {
        id: `SL-ADJ-${Date.now()}`,
        date: payload.date,
        productId: payload.productId,
        batchId: payload.batchId,
        batchNumber: payload.batchNumber,
        warehouseId: payload.warehouseId,
        type:
          payload.adjustmentType === 'Damage / Expiry Write-Off'
            ? 'Damage / Expiry Write-Off'
            : 'Stock Adjustment',
        referenceNumber: adjustmentNumber,
        qtyIn: isIncrease ? payload.quantity : 0,
        qtyOut: isIncrease ? 0 : payload.quantity,
        runningBalance: nextStock,
        unitCost: prod?.purchasePrice || 0,
        remarks: payload.reason,
      }

      return {
        ...prev,
        products: prev.products.map((p) => (p.id === payload.productId ? { ...p, currentStock: nextStock } : p)),
        batches: payload.batchId
          ? prev.batches.map((b) =>
              b.id === payload.batchId
                ? {
                    ...b,
                    qtyAvailable: Math.max(
                      0,
                      b.qtyAvailable + (isIncrease ? payload.quantity : -payload.quantity)
                    ),
                  }
                : b
            )
          : prev.batches,
        stockLedger: [ledgerEntry, ...prev.stockLedger],
        stockAdjustments: [created, ...prev.stockAdjustments],
      }
    })

    notify('Stock Adjusted', `${adjustmentNumber} updated inventory & stock ledger.`)
    return created
  }

  const createStockTransfer: ERPContextValue['createStockTransfer'] = (payload) => {
    if (payload.fromWarehouseId === payload.toWarehouseId) {
      return { ok: false, message: 'Source and destination warehouses must differ.' }
    }
    const transferNumber = getNextDocNumber(
      'TRF-26-',
      state.stockTransfers.map((t) => t.transferNumber)
    )
    const created: StockTransfer = {
      ...payload,
      id: `TRF-${Date.now().toString().slice(-6)}`,
      transferNumber,
      status: 'Completed',
    }
    const prod = state.products.find((p) => p.id === payload.productId)
    setState((prev) => ({
      ...prev,
      batches: payload.batchId
        ? prev.batches.map((b) =>
            b.id === payload.batchId ? { ...b, warehouseId: payload.toWarehouseId } : b
          )
        : prev.batches,
      stockLedger: [
        {
          id: `SL-TRF-${Date.now()}`,
          date: payload.date,
          productId: payload.productId,
          batchId: payload.batchId,
          batchNumber: payload.batchNumber,
          warehouseId: payload.toWarehouseId,
          type: 'Stock Transfer',
          referenceNumber: transferNumber,
          qtyIn: payload.quantity,
          qtyOut: payload.quantity,
          runningBalance: prod?.currentStock || 0,
          unitCost: prod?.purchasePrice || 0,
          remarks: `Transfer ${payload.fromWarehouseId} → ${payload.toWarehouseId}`,
        },
        ...prev.stockLedger,
      ],
      stockTransfers: [created, ...prev.stockTransfers],
    }))
    notify('Stock Transfer Completed', `${transferNumber} moved ${payload.quantity} units between warehouses.`)
    return { ok: true, message: transferNumber }
  }

  const addUser = (user: Omit<AppUser, 'id'>): AppUser => {
    const created: AppUser = { ...user, id: `USR-${Date.now().toString().slice(-4)}` }
    setState((prev) => ({ ...prev, users: [created, ...prev.users] }))
    notify('User Added', `${created.name} assigned to ${created.role}.`)
    return created
  }

  const updateUser = (user: AppUser) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === user.id ? user : u)),
    }))
    notify('User Updated', `${user.name}'s profile and role updated.`)
  }

  const addRole = (role: Omit<RoleDefinition, 'id'>): RoleDefinition => {
    const created: RoleDefinition = { ...role, id: `ROLE-${Date.now().toString().slice(-4)}` }
    setState((prev) => ({ ...prev, roles: [...prev.roles, created] }))
    notify('Role Created', `Role "${created.name}" added to permission matrix.`)
    return created
  }

  const updateRole = (role: RoleDefinition) => {
    setState((prev) => ({
      ...prev,
      roles: prev.roles.map((r) => (r.id === role.id ? role : r)),
    }))
    notify('Role Permissions Saved', `Updated access permissions for ${role.name}.`)
  }

  const addPriceList = (priceList: Omit<PriceList, 'id'>): PriceList => {
    const created: PriceList = { ...priceList, id: `PL-${Date.now().toString().slice(-4)}` }
    setState((prev) => ({ ...prev, priceLists: [...prev.priceLists, created] }))
    notify('Channel Tier Added', `${created.name} (${created.discountPercent}% discount) created.`)
    return created
  }

  const updatePriceList = (priceList: PriceList) => {
    setState((prev) => ({
      ...prev,
      priceLists: prev.priceLists.map((pl) => (pl.id === priceList.id ? priceList : pl)),
    }))
    notify('Channel Tier Updated', `${priceList.name} saved.`)
  }

  const setChannelPriceOverride = (priceListId: string, productId: string, rate: number) => {
    setState((prev) => ({
      ...prev,
      channelPriceOverrides: {
        ...prev.channelPriceOverrides,
        [priceListId]: {
          ...(prev.channelPriceOverrides[priceListId] || {}),
          [productId]: round2(Math.max(0, rate)),
        },
      },
    }))
    notify('Channel Rate Saved', 'Custom product channel rate updated.')
  }

  const clearChannelPriceOverride = (priceListId: string, productId: string) => {
    setState((prev) => {
      const nextTier = { ...(prev.channelPriceOverrides[priceListId] || {}) }
      delete nextTier[productId]
      return {
        ...prev,
        channelPriceOverrides: {
          ...prev.channelPriceOverrides,
          [priceListId]: nextTier,
        },
      }
    })
    notify('Override Cleared', 'Reverted SKU to default channel tier discount.', 'info')
  }

  const updateCompanySettings = (patch: Partial<CompanySettings>) => {
    setState((prev) => ({
      ...prev,
      companySettings: { ...prev.companySettings, ...patch },
    }))
    notify('Settings Saved', 'Demo company configuration updated.')
  }

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }))
  }

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }))
  }

  const resetDemoData = () => {
    const fresh = buildSeedState()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh))
    setState(fresh)
    notify('Demo Data Restored', 'All orders, invoices, payments & stock reset to initial demo state.', 'info')
  }

  return (
    <ERPContext.Provider
      value={{
        state,
        toasts,
        notify,
        dismissToast,
        addProduct,
        updateProduct,
        importProducts,
        addCustomer,
        updateCustomer,
        addSupplier,
        updateSupplier,
        addWarehouse,
        createQuotation,
        convertQuotationToOrder,
        createSalesOrder,
        reserveOrderStock,
        dispatchSalesOrder,
        convertOrderToInvoice,
        cancelSalesOrder,
        createSalesInvoice,
        duplicateSalesInvoice,
        cancelSalesInvoice,
        recordCustomerReceipt,
        recordSupplierPayment,
        recordSalesReturn,
        createPurchaseOrder,
        recordGoodsReceipt,
        createPurchaseInvoice,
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
