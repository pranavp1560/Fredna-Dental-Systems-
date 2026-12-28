import type {
  CompanySettings,
  CreditNote,
  Customer,
  ERPState,
  ExpiryStatus,
  GSTRate,
  LineItemBase,
  Product,
  ProductBatch,
  PurchaseInvoice,
  ReceiptEntry,
  SalesInvoice,
  Supplier,
  SupplierPaymentEntry,
} from '@/types/erp'
import { diffDays, toISODate } from '@/lib/formatters'

export const TODAY_ISO = toISODate(new Date())

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100
}

/**
 * Computes GST breakdown (CGST+SGST for intra-state vs IGST for inter-state)
 * based on company state code and party place of supply state code.
 */
export function calculateGST(
  taxableAmount: number,
  gstRate: GSTRate,
  companyStateCode: string,
  partyStateCode: string
): { cgst: number; sgst: number; igst: number; totalTax: number; isInterState: boolean } {
  const isInterState = Boolean(partyStateCode && companyStateCode && partyStateCode !== companyStateCode)
  const totalTax = round2((taxableAmount * gstRate) / 100)
  if (isInterState) {
    return { cgst: 0, sgst: 0, igst: totalTax, totalTax, isInterState }
  }
  const cgst = round2(totalTax / 2)
  const sgst = round2(totalTax - cgst)
  return { cgst, sgst, igst: 0, totalTax, isInterState }
}

/**
 * Calculates a single line item's taxable value, GST components, and total.
 */
export function calculateLineItem(
  params: {
    id: string
    product: Product
    qty: number
    rate?: number
    discountPercent?: number
    batchId?: string
    batchNumber?: string
    includeGst?: boolean
  },
  companyStateCode: string,
  partyStateCode: string
): LineItemBase {
  const qty = Math.max(0, params.qty)
  const rate = params.rate ?? params.product.sellingPrice
  const discountPercent = Math.min(100, Math.max(0, params.discountPercent ?? 0))
  const gross = round2(qty * rate)
  const discount = round2((gross * discountPercent) / 100)
  const taxableAmount = round2(gross - discount)
  const effGstRate = params.includeGst === false ? 0 : params.product.gstRate
  const gst = calculateGST(taxableAmount, effGstRate, companyStateCode, partyStateCode)

  return {
    id: params.id,
    productId: params.product.id,
    sku: params.product.sku,
    productName: params.product.name,
    hsnCode: params.product.hsnCode,
    uom: params.product.uom,
    qty,
    rate,
    discountPercent,
    gstRate: effGstRate,
    taxableAmount,
    cgstAmount: gst.cgst,
    sgstAmount: gst.sgst,
    igstAmount: gst.igst,
    totalAmount: round2(taxableAmount + gst.totalTax),
    batchId: params.batchId,
    batchNumber: params.batchNumber,
  }
}

/**
 * Aggregates invoice/order totals including round-off to nearest rupee.
 */
export function calculateDocumentTotals(items: LineItemBase[]) {
  const subtotal = round2(items.reduce((sum, item) => sum + item.qty * item.rate, 0))
  const taxableAmount = round2(items.reduce((sum, item) => sum + item.taxableAmount, 0))
  const totalDiscount = round2(subtotal - taxableAmount)
  const cgstTotal = round2(items.reduce((sum, item) => sum + item.cgstAmount, 0))
  const sgstTotal = round2(items.reduce((sum, item) => sum + item.sgstAmount, 0))
  const igstTotal = round2(items.reduce((sum, item) => sum + item.igstAmount, 0))
  const rawGrand = taxableAmount + cgstTotal + sgstTotal + igstTotal
  const roundedGrand = Math.round(rawGrand)
  const roundOff = round2(roundedGrand - rawGrand)

  return {
    subtotal,
    totalDiscount,
    taxableAmount,
    cgstTotal,
    sgstTotal,
    igstTotal,
    roundOff,
    grandTotal: roundedGrand,
  }
}

/**
 * Determines batch expiry status relative to reference date.
 */
export function getExpiryStatus(expiryDate: string, referenceDate = TODAY_ISO): {
  status: ExpiryStatus
  daysRemaining: number
} {
  if (!expiryDate) return { status: 'No Expiry', daysRemaining: 9999 }
  const days = diffDays(referenceDate, expiryDate)
  if (days < 0) return { status: 'Expired', daysRemaining: days }
  if (days <= 30) return { status: 'Expiring in 30 Days', daysRemaining: days }
  if (days <= 60) return { status: 'Expiring in 60 Days', daysRemaining: days }
  if (days <= 90) return { status: 'Expiring in 90 Days', daysRemaining: days }
  return { status: 'Good Stock', daysRemaining: days }
}

/**
 * Returns FEFO (First Expiry, First Out) suggested batches for dispatch,
 * strictly excluding expired batches or batches with zero available stock.
 */
export function suggestFEFOBatches(
  productId: string,
  requiredQty: number,
  batches: ProductBatch[],
  referenceDate = TODAY_ISO
): Array<{ batch: ProductBatch; allocateQty: number; daysRemaining: number }> {
  const eligible = batches
    .filter((b) => {
      if (b.productId !== productId || b.qtyAvailable <= 0) return false
      const { status } = getExpiryStatus(b.expiryDate, referenceDate)
      return status !== 'Expired'
    })
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))

  let remaining = requiredQty
  const suggestions: Array<{ batch: ProductBatch; allocateQty: number; daysRemaining: number }> = []
  for (const batch of eligible) {
    if (remaining <= 0) break
    const take = Math.min(batch.qtyAvailable, remaining)
    suggestions.push({
      batch,
      allocateQty: take,
      daysRemaining: diffDays(referenceDate, batch.expiryDate),
    })
    remaining -= take
  }
  return suggestions
}

export function getProductStockMetrics(product: Product, batches: ProductBatch[], referenceDate = TODAY_ISO) {
  const productBatches = batches.filter((b) => b.productId === product.id)
  const validBatches = productBatches.filter((b) => getExpiryStatus(b.expiryDate, referenceDate).status !== 'Expired')
  const expiredBatches = productBatches.filter((b) => getExpiryStatus(b.expiryDate, referenceDate).status === 'Expired')
  const availableQty = Math.max(0, product.currentStock - product.reservedStock)
  const stockValue = round2(product.currentStock * product.purchasePrice)

  let stockStatus: 'Out of Stock' | 'Critical Low' | 'Low Stock' | 'Optimal' = 'Optimal'
  if (product.currentStock <= 0) stockStatus = 'Out of Stock'
  else if (product.currentStock <= Math.ceil(product.minStockLevel * 0.5)) stockStatus = 'Critical Low'
  else if (product.currentStock <= product.minStockLevel) stockStatus = 'Low Stock'

  return {
    availableQty,
    stockValue,
    batchCount: productBatches.length,
    validBatchCount: validBatches.length,
    expiredQty: expiredBatches.reduce((s, b) => s + b.qtyAvailable, 0),
    stockStatus,
  }
}

export function getInvoiceOutstanding(invoice: SalesInvoice): number {
  if (invoice.status === 'Cancelled') return 0
  return Math.max(0, round2(invoice.grandTotal - invoice.paidAmount))
}

export function getInvoiceStatusComputed(invoice: SalesInvoice, referenceDate = TODAY_ISO): SalesInvoice['status'] {
  if (invoice.status === 'Cancelled') return 'Cancelled'
  const outstanding = getInvoiceOutstanding(invoice)
  if (outstanding <= 0.01) return 'Paid'
  if (invoice.paidAmount > 0) {
    return invoice.dueDate < referenceDate ? 'Overdue' : 'Partially Paid'
  }
  return invoice.dueDate < referenceDate ? 'Overdue' : 'Unpaid'
}

export function getCustomerOutstanding(
  customer: Customer,
  invoices: SalesInvoice[],
  creditNotes: CreditNote[],
  receipts: ReceiptEntry[]
): {
  openingBalance: number
  invoicedTotal: number
  paidTotal: number
  creditNoteTotal: number
  unallocatedReceipts: number
  outstanding: number
} {
  const custInvoices = invoices.filter((i) => i.customerId === customer.id && i.status !== 'Cancelled')
  const invoicedTotal = round2(custInvoices.reduce((s, i) => s + i.grandTotal, 0))
  const custReceipts = receipts.filter((r) => r.customerId === customer.id)
  const totalReceived = round2(custReceipts.reduce((s, r) => s + r.amountReceived, 0))
  const unallocatedReceipts = round2(custReceipts.reduce((s, r) => s + r.unallocatedAmount, 0))
  const creditNoteTotal = round2(
    creditNotes
      .filter((c) => c.customerId === customer.id && c.status !== 'Cancelled')
      .reduce((s, c) => s + c.totalAmount, 0)
  )
  const outstanding = round2(customer.openingBalance + invoicedTotal - totalReceived - creditNoteTotal)

  return {
    openingBalance: customer.openingBalance,
    invoicedTotal,
    paidTotal: totalReceived,
    creditNoteTotal,
    unallocatedReceipts,
    outstanding,
  }
}

export function getSupplierOutstanding(
  supplier: Supplier,
  purchaseInvoices: PurchaseInvoice[],
  supplierPayments: SupplierPaymentEntry[]
): number {
  const billed = purchaseInvoices
    .filter((p) => p.supplierId === supplier.id)
    .reduce((s, p) => s + p.grandTotal, 0)
  const paid = supplierPayments
    .filter((p) => p.supplierId === supplier.id)
    .reduce((s, p) => s + p.amountPaid, 0)
  return round2(supplier.openingBalance + billed - paid)
}

export type AgeingBucket = '0-30 Days' | '31-60 Days' | '61-90 Days' | '90+ Days'

export function getAgeingBucket(invoiceDate: string, referenceDate = TODAY_ISO): {
  ageDays: number
  bucket: AgeingBucket
} {
  const ageDays = Math.max(0, diffDays(invoiceDate, referenceDate))
  if (ageDays <= 30) return { ageDays, bucket: '0-30 Days' }
  if (ageDays <= 60) return { ageDays, bucket: '31-60 Days' }
  if (ageDays <= 90) return { ageDays, bucket: '61-90 Days' }
  return { ageDays, bucket: '90+ Days' }
}

export function computeAccountingReports(state: ERPState, fromDate?: string, toDate?: string) {
  const inRange = (d: string) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate)

  const activeInvoices = state.salesInvoices.filter((i) => i.status !== 'Cancelled' && inRange(i.invoiceDate))
  const salesRevenue = round2(activeInvoices.reduce((s, i) => s + i.taxableAmount, 0))
  const salesGST = round2(activeInvoices.reduce((s, i) => s + i.cgstTotal + i.sgstTotal + i.igstTotal, 0))
  const salesReturnsTotal = round2(
    state.salesReturns.filter((r) => inRange(r.returnDate)).reduce((s, r) => s + r.taxableAmount, 0)
  )
  const netSales = round2(salesRevenue - salesReturnsTotal)

  const productMap = new Map(state.products.map((p) => [p.id, p]))
  const cogs = round2(
    activeInvoices.reduce((sum, inv) => {
      return (
        sum +
        inv.items.reduce((itemSum, item) => {
          const prod = productMap.get(item.productId)
          return itemSum + (prod ? prod.purchasePrice * item.qty : item.taxableAmount * 0.65)
        }, 0)
      )
    }, 0)
  )

  const grossProfit = round2(netSales - cogs)
  const operatingExpenses = round2(
    state.expenses
      .filter((e) => e.category !== 'Fixed Asset' && inRange(e.date))
      .reduce((s, e) => s + e.amount, 0)
  )
  const netProfit = round2(grossProfit - operatingExpenses)

  // Balances across entire ledger up to toDate
  const allActiveInvoices = state.salesInvoices.filter((i) => i.status !== 'Cancelled' && (!toDate || i.invoiceDate <= toDate))
  const totalReceivables = round2(
    state.customers.reduce(
      (s, c) =>
        s +
        getCustomerOutstanding(
          c,
          allActiveInvoices,
          state.creditNotes.filter((cn) => !toDate || cn.date <= toDate),
          state.receipts.filter((r) => !toDate || r.date <= toDate)
        ).outstanding,
      0
    )
  )

  const totalPayables = round2(
    state.suppliers.reduce(
      (s, sup) =>
        s +
        getSupplierOutstanding(
          sup,
          state.purchaseInvoices.filter((pi) => !toDate || pi.billDate <= toDate),
          state.supplierPayments.filter((sp) => !toDate || sp.date <= toDate)
        ),
      0
    )
  )

  const inventoryValue = round2(
    state.products.reduce((s, p) => s + p.currentStock * p.purchasePrice, 0)
  )

  const totalReceiptsAmount = state.receipts
    .filter((r) => !toDate || r.date <= toDate)
    .reduce((s, r) => s + r.amountReceived, 0)
  const totalSupplierPaid = state.supplierPayments
    .filter((p) => !toDate || p.date <= toDate)
    .reduce((s, p) => s + p.amountPaid, 0)
  const totalExpensesPaid = state.expenses
    .filter((e) => !toDate || e.date <= toDate)
    .reduce((s, e) => s + e.amount, 0)

  const openingCashAndBank = 1250000
  const cashAndBankBalance = round2(openingCashAndBank + totalReceiptsAmount - totalSupplierPaid - totalExpensesPaid)
  const fixedAssets = 1850000

  const purchaseTaxable = round2(
    state.purchaseInvoices.filter((p) => inRange(p.billDate)).reduce((s, p) => s + p.taxableAmount, 0)
  )
  const purchaseGST = round2(
    state.purchaseInvoices
      .filter((p) => inRange(p.billDate))
      .reduce((s, p) => s + p.cgstTotal + p.sgstTotal + p.igstTotal, 0)
  )
  const netGSTPayable = round2(Math.max(0, salesGST - purchaseGST))

  const periodInvoices = state.salesInvoices.filter((i) => i.status !== 'Cancelled' && inRange(i.invoiceDate))
  const periodReceipts = state.receipts.filter((r) => inRange(r.date))
  const periodCreditNotes = state.creditNotes.filter((cn) => inRange(cn.date))
  const periodPurchaseInvoices = state.purchaseInvoices.filter((p) => inRange(p.billDate))
  const periodSupplierPayments = state.supplierPayments.filter((sp) => inRange(sp.date))
  const periodExpenses = state.expenses.filter((e) => e.category !== 'Fixed Asset' && inRange(e.date))

  const periodInvoicesGross = round2(periodInvoices.reduce((s, i) => s + i.grandTotal, 0))
  const periodSalesRoundOff = round2(periodInvoices.reduce((s, i) => s + i.roundOff, 0))
  const periodReceiptsSum = round2(periodReceipts.reduce((s, r) => s + r.amountReceived, 0))
  const periodCreditNotesGross = round2(periodCreditNotes.reduce((s, cn) => s + cn.totalAmount, 0))
  const periodCreditNotesTaxable = round2(periodCreditNotes.reduce((s, cn) => s + cn.taxableAmount, 0))
  const periodCreditNotesGST = round2(periodCreditNotesGross - periodCreditNotesTaxable)

  const periodPurchasesGross = round2(periodPurchaseInvoices.reduce((s, p) => s + p.grandTotal, 0))
  const periodPurchaseRoundOff = round2(
    periodPurchasesGross - purchaseTaxable - purchaseGST
  )
  const periodSupplierPaidSum = round2(periodSupplierPayments.reduce((s, p) => s + p.amountPaid, 0))
  const periodExpensesSum = round2(periodExpenses.reduce((s, e) => s + e.amount, 0))

  const openingDebtors = round2(state.customers.reduce((s, c) => s + c.openingBalance, 0))
  const openingCreditors = round2(state.suppliers.reduce((s, sup) => s + sup.openingBalance, 0))
  const openingCapitalAndReserves = round2(
    fixedAssets + openingCashAndBank + openingDebtors + inventoryValue - openingCreditors
  )
  const netRoundOff = round2(periodSalesRoundOff - periodPurchaseRoundOff)

  // Trial Balance Rows (Double-entry balanced across Opening, Period & Closing)
  const trialBalance = [
    {
      ledger: 'Capital & Opening Reserves (Fredna Promoters)',
      group: 'Capital',
      openingDr: 0,
      openingCr: openingCapitalAndReserves,
      periodDr: 0,
      periodCr: 0,
    },
    {
      ledger: 'Fixed Assets (Dental Lab & Warehouse Equipment)',
      group: 'Fixed Assets',
      openingDr: fixedAssets,
      openingCr: 0,
      periodDr: 0,
      periodCr: 0,
    },
    {
      ledger: 'Cash & Bank Accounts (HDFC / ICICI / Cash)',
      group: 'Current Assets',
      openingDr: openingCashAndBank,
      openingCr: 0,
      periodDr: periodReceiptsSum,
      periodCr: round2(periodSupplierPaidSum + periodExpensesSum),
    },
    {
      ledger: 'Sundry Debtors (Trade Receivables)',
      group: 'Current Assets',
      openingDr: openingDebtors,
      openingCr: 0,
      periodDr: periodInvoicesGross,
      periodCr: round2(periodReceiptsSum + periodCreditNotesGross),
    },
    {
      ledger: 'Opening / Base Stock-in-Hand',
      group: 'Current Assets',
      openingDr: inventoryValue,
      openingCr: 0,
      periodDr: 0,
      periodCr: 0,
    },
    {
      ledger: 'Sundry Creditors (Trade Payables)',
      group: 'Current Liabilities',
      openingDr: 0,
      openingCr: openingCreditors,
      periodDr: periodSupplierPaidSum,
      periodCr: periodPurchasesGross,
    },
    {
      ledger: 'Output GST Payable (CGST/SGST/IGST)',
      group: 'Duties & Taxes',
      openingDr: 0,
      openingCr: 0,
      periodDr: periodCreditNotesGST,
      periodCr: salesGST,
    },
    {
      ledger: 'Input GST Credit (ITC)',
      group: 'Duties & Taxes',
      openingDr: 0,
      openingCr: 0,
      periodDr: purchaseGST,
      periodCr: 0,
    },
    {
      ledger: 'Sales Revenue Account',
      group: 'Direct Income',
      openingDr: 0,
      openingCr: 0,
      periodDr: periodCreditNotesTaxable,
      periodCr: salesRevenue,
    },
    {
      ledger: 'Purchase Account (Dental Stock)',
      group: 'Direct Expense',
      openingDr: 0,
      openingCr: 0,
      periodDr: purchaseTaxable,
      periodCr: 0,
    },
    {
      ledger: 'Operating & Administrative Expenses',
      group: 'Indirect Expense',
      openingDr: 0,
      openingCr: 0,
      periodDr: periodExpensesSum,
      periodCr: 0,
    },
    {
      ledger: 'Invoice Round-Off Account',
      group: 'Indirect Income / Expense',
      openingDr: 0,
      openingCr: 0,
      periodDr: netRoundOff < 0 ? Math.abs(netRoundOff) : 0,
      periodCr: netRoundOff > 0 ? netRoundOff : 0,
    },
  ].map((row) => {
    const net = row.openingDr - row.openingCr + row.periodDr - row.periodCr
    return {
      ...row,
      closingDr: net > 0 ? round2(net) : 0,
      closingCr: net < 0 ? round2(Math.abs(net)) : 0,
    }
  })

  return {
    profitAndLoss: {
      salesRevenue,
      salesReturns: salesReturnsTotal,
      netSales,
      cogs,
      grossProfit,
      grossMarginPct: netSales > 0 ? round2((grossProfit / netSales) * 100) : 0,
      operatingExpenses,
      netProfit,
      netMarginPct: netSales > 0 ? round2((netProfit / netSales) * 100) : 0,
    },
    balanceSheet: {
      assets: {
        fixedAssets,
        inventory: inventoryValue,
        receivables: Math.max(0, totalReceivables),
        cashAndBank: cashAndBankBalance,
        inputGstCredit: purchaseGST,
        totalAssets: round2(
          fixedAssets + inventoryValue + Math.max(0, totalReceivables) + cashAndBankBalance + purchaseGST
        ),
      },
      liabilitiesAndCapital: {
        capital: 4500000,
        retainedEarningsAndProfit: netProfit,
        payables: Math.max(0, totalPayables),
        gstPayable: salesGST,
        balancingReserve: round2(
          fixedAssets +
            inventoryValue +
            Math.max(0, totalReceivables) +
            cashAndBankBalance +
            purchaseGST -
            (4500000 + netProfit + Math.max(0, totalPayables) + salesGST)
        ),
      },
    },
    gst: {
      salesTaxable: salesRevenue,
      salesCGST: round2(activeInvoices.reduce((s, i) => s + i.cgstTotal, 0)),
      salesSGST: round2(activeInvoices.reduce((s, i) => s + i.sgstTotal, 0)),
      salesIGST: round2(activeInvoices.reduce((s, i) => s + i.igstTotal, 0)),
      salesGSTTotal: salesGST,
      purchaseTaxable,
      purchaseCGST: round2(
        state.purchaseInvoices.filter((p) => inRange(p.billDate)).reduce((s, p) => s + p.cgstTotal, 0)
      ),
      purchaseSGST: round2(
        state.purchaseInvoices.filter((p) => inRange(p.billDate)).reduce((s, p) => s + p.sgstTotal, 0)
      ),
      purchaseIGST: round2(
        state.purchaseInvoices.filter((p) => inRange(p.billDate)).reduce((s, p) => s + p.igstTotal, 0)
      ),
      purchaseGSTTotal: purchaseGST,
      netGSTPayable,
    },
    trialBalance,
  }
}

export function getNextDocNumber(prefix: string, existingNumbers: string[], minDigits = 4): string {
  let maxSeq = 0
  for (const num of existingNumbers) {
    if (!num) continue
    const match = num.match(/(\d+)$/)
    if (match) {
      const parsed = parseInt(match[1], 10)
      if (parsed > maxSeq) maxSeq = parsed
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(minDigits, '0')}`
}

export interface CustomerLedgerRow {
  id: string
  date: string
  transactionType: 'Opening Balance' | 'Sales Invoice' | 'Payment Received' | 'Credit Note' | 'Debit Note'
  referenceNumber: string
  description: string
  debit: number
  credit: number
  runningBalance: number
  route?: string
}

export function getCustomerLedger(
  state: ERPState,
  customer: Customer,
  fromDate = '',
  toDate = '',
  typeFilter = 'ALL'
): {
  openingBalance: number
  totalDebit: number
  totalCredit: number
  closingBalance: number
  rows: CustomerLedgerRow[]
} {
  const raw: Array<Omit<CustomerLedgerRow, 'runningBalance'>> = []

  state.salesInvoices
    .filter((i) => i.customerId === customer.id && i.status !== 'Cancelled')
    .forEach((i) => {
      raw.push({
        id: `LED-SI-${i.id}`,
        date: i.invoiceDate,
        transactionType: 'Sales Invoice',
        referenceNumber: i.invoiceNumber,
        description:
          i.sourceType === 'Surgical Guide'
            ? `Surgical Guide Invoice (${i.sourceNumber || ''}${i.surgicalGuideDetails?.productDescription ? ` • ${i.surgicalGuideDetails.productDescription}` : ''})`
            : `GST Sales Invoice (${i.items.length} items${i.orderReference ? ` • Ref ${i.orderReference}` : ''})`,
        debit: i.grandTotal,
        credit: 0,
        route: `/invoices?view=${i.id}`,
      })
    })

  state.receipts
    .filter((r) => r.customerId === customer.id)
    .forEach((r) => {
      raw.push({
        id: `LED-RC-${r.id}`,
        date: r.date,
        transactionType: 'Payment Received',
        referenceNumber: r.receiptNumber,
        description: `Payment via ${r.paymentMode} (${r.accountName}${r.transactionRef ? ` • Ref ${r.transactionRef}` : ''})`,
        debit: 0,
        credit: r.amountReceived,
      })
    })

  state.creditNotes
    .filter((cn) => cn.customerId === customer.id && cn.status !== 'Cancelled')
    .forEach((cn) => {
      raw.push({
        id: `LED-CN-${cn.id}`,
        date: cn.date,
        transactionType: 'Credit Note',
        referenceNumber: cn.creditNoteNumber,
        description: `${cn.noteKind} — ${cn.reason}${cn.invoiceNumber ? ` (Inv ${cn.invoiceNumber})` : ''}`,
        debit: 0,
        credit: cn.totalAmount,
        route: '/credit-notes',
      })
    })

  raw.sort((a, b) => a.date.localeCompare(b.date) || a.referenceNumber.localeCompare(b.referenceNumber))

  let periodOpening = round2(customer.openingBalance)
  const scoped: Array<Omit<CustomerLedgerRow, 'runningBalance'>> = []

  raw.forEach((row) => {
    if (fromDate && row.date < fromDate) {
      periodOpening = round2(periodOpening + row.debit - row.credit)
      return
    }
    if (toDate && row.date > toDate) return
    if (typeFilter !== 'ALL' && row.transactionType !== typeFilter) return
    scoped.push(row)
  })

  const includeOpeningRow = typeFilter === 'ALL' || typeFilter === 'Opening Balance'
  let running = periodOpening
  const rows: CustomerLedgerRow[] = []

  if (includeOpeningRow) {
    rows.push({
      id: `LED-OPEN-${customer.id}`,
      date: fromDate || state.companySettings.financialYearStart || '2026-04-01',
      transactionType: 'Opening Balance',
      referenceNumber: customer.code,
      description: fromDate ? `Opening Balance brought forward as of ${fromDate}` : 'Opening Receivable Balance',
      debit: periodOpening > 0 ? periodOpening : 0,
      credit: periodOpening < 0 ? Math.abs(periodOpening) : 0,
      runningBalance: periodOpening,
    })
  }

  let totalDebit = 0
  let totalCredit = 0

  scoped.forEach((r) => {
    running = round2(running + r.debit - r.credit)
    totalDebit = round2(totalDebit + r.debit)
    totalCredit = round2(totalCredit + r.credit)
    rows.push({
      ...r,
      runningBalance: running,
    })
  })

  return {
    openingBalance: periodOpening,
    totalDebit,
    totalCredit,
    closingBalance: running,
    rows,
  }
}

export function buildCompanyBranches(settings: CompanySettings) {
  return [
    { id: 'BR-MUM', name: 'Mumbai HQ (Andheri East)', state: 'Maharashtra', stateCode: '27' },
    { id: 'BR-PUN', name: 'Pune Distribution Hub', state: 'Maharashtra', stateCode: '27' },
    { id: 'BR-DEMO', name: `${settings.companyName} — Demo Unit`, state: settings.state, stateCode: settings.stateCode },
  ]
}
