import * as XLSX from 'xlsx'
import type {
  CompanySettings,
  CreditNote,
  Customer,
  DebitNote,
  ERPState,
  Product,
  PurchaseInvoice,
  ReceiptEntry,
  SalesInvoice,
  Supplier,
  SupplierPaymentEntry,
} from '@/types/erp'
import { round2 } from '@/lib/erp-engine'

export interface TallyLedgerMapping {
  tallyCompanyName: string
  salesLedger: string
  purchaseLedger: string
  salesReturnLedger: string
  purchaseReturnLedger: string
  outputCgstLedger: string
  outputSgstLedger: string
  outputIgstLedger: string
  inputCgstLedger: string
  inputSgstLedger: string
  inputIgstLedger: string
  roundOffLedger: string
  bankLedger: string
  cashLedger: string
  includeInventory: boolean
  voucherTypes: {
    sales: boolean
    purchase: boolean
    receipt: boolean
    payment: boolean
    creditNote: boolean
    debitNote: boolean
  }
}

export function getDefaultTallyMapping(company: CompanySettings): TallyLedgerMapping {
  return {
    tallyCompanyName: company.companyName,
    salesLedger: 'Dental Goods Sales',
    purchaseLedger: 'Dental Goods Purchase',
    salesReturnLedger: 'Sales Return Account',
    purchaseReturnLedger: 'Purchase Return Account',
    outputCgstLedger: 'Output CGST',
    outputSgstLedger: 'Output SGST',
    outputIgstLedger: 'Output IGST',
    inputCgstLedger: 'Input CGST',
    inputSgstLedger: 'Input SGST',
    inputIgstLedger: 'Input IGST',
    roundOffLedger: 'Round Off',
    bankLedger: 'HDFC Bank Current A/C',
    cashLedger: 'Cash',
    includeInventory: true,
    voucherTypes: {
      sales: true,
      purchase: true,
      receipt: true,
      payment: true,
      creditNote: true,
      debitNote: true,
    },
  }
}

function escXml(val: string | number | undefined | null): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function tallyDate(isoDate: string): string {
  return isoDate.replace(/-/g, '')
}

function ledgerEntryXml(ledgerName: string, amountSigned: number, extraInnerXml = ''): string {
  const amt = round2(amountSigned)
  const isDebit = amt < 0
  return `        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${escXml(ledgerName)}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>${isDebit ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
          <AMOUNT>${amt.toFixed(2)}</AMOUNT>${extraInnerXml ? `\n${extraInnerXml}` : ''}
        </ALLLEDGERENTRIES.LIST>`
}

function buildSalesVoucherXml(
  inv: SalesInvoice,
  customer: Customer | undefined,
  mapping: TallyLedgerMapping
): string {
  const partyName = customer?.name || 'Sundry Debtor'
  const entries: string[] = [ledgerEntryXml(partyName, -inv.grandTotal)]

  const inventoryXml =
    mapping.includeInventory && inv.items.length > 0
      ? inv.items
          .map((it) => {
            const lineAmt = round2(it.taxableAmount)
            return `          <INVENTORYALLOCATIONS.LIST>
            <STOCKITEMNAME>${escXml(it.productName)}</STOCKITEMNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <RATE>${it.rate.toFixed(2)}/${escXml(it.uom)}</RATE>
            <DISCOUNT>${it.discountPercent}</DISCOUNT>
            <AMOUNT>${lineAmt.toFixed(2)}</AMOUNT>
            <ACTUALQTY>${it.qty} ${escXml(it.uom)}</ACTUALQTY>
            <BILLEDQTY>${it.qty} ${escXml(it.uom)}</BILLEDQTY>
          </INVENTORYALLOCATIONS.LIST>`
          })
          .join('\n')
      : ''

  entries.push(ledgerEntryXml(mapping.salesLedger, inv.taxableAmount, inventoryXml))
  if (inv.cgstTotal > 0) entries.push(ledgerEntryXml(mapping.outputCgstLedger, inv.cgstTotal))
  if (inv.sgstTotal > 0) entries.push(ledgerEntryXml(mapping.outputSgstLedger, inv.sgstTotal))
  if (inv.igstTotal > 0) entries.push(ledgerEntryXml(mapping.outputIgstLedger, inv.igstTotal))
  if (Math.abs(inv.roundOff) >= 0.005) {
    entries.push(ledgerEntryXml(mapping.roundOffLedger, inv.roundOff))
  }

  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER REMOTEID="FDS-SALES-${escXml(inv.id)}" VCHTYPE="Sales" ACTION="Create">
        <DATE>${tallyDate(inv.invoiceDate)}</DATE>
        <GUID>FDS-SALES-${escXml(inv.id)}</GUID>
        <NARRATION>${escXml(`Sales Invoice ${inv.invoiceNumber}${inv.orderReference ? ` | Ref ${inv.orderReference}` : ''}`)}</NARRATION>
        <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escXml(inv.invoiceNumber)}</VOUCHERNUMBER>
        <REFERENCE>${escXml(inv.invoiceNumber)}</REFERENCE>
        <PARTYLEDGERNAME>${escXml(partyName)}</PARTYLEDGERNAME>
        <PARTYNAME>${escXml(partyName)}</PARTYNAME>
        <PARTYGSTIN>${escXml(customer?.gstin || '')}</PARTYGSTIN>
        <PLACEOFSUPPLY>${escXml(inv.placeOfSupply)}</PLACEOFSUPPLY>
        <PERSISTEDVIEW>${mapping.includeInventory && inv.items.length > 0 ? 'Invoice Voucher View' : 'Accounting Voucher View'}</PERSISTEDVIEW>
${entries.join('\n')}
      </VOUCHER>
    </TALLYMESSAGE>`
}

function buildPurchaseVoucherXml(
  pi: PurchaseInvoice,
  supplier: Supplier | undefined,
  mapping: TallyLedgerMapping
): string {
  const partyName = supplier?.name || 'Sundry Creditor'
  const computedSum = round2(pi.taxableAmount + pi.cgstTotal + pi.sgstTotal + pi.igstTotal)
  const roundDiff = round2(pi.grandTotal - computedSum)

  const inventoryXml = mapping.includeInventory
    ? pi.items
        .map((it) => {
          const lineAmt = -round2(it.taxableAmount)
          return `          <INVENTORYALLOCATIONS.LIST>
            <STOCKITEMNAME>${escXml(it.productName)}</STOCKITEMNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <RATE>${it.rate.toFixed(2)}/${escXml(it.uom)}</RATE>
            <AMOUNT>${lineAmt.toFixed(2)}</AMOUNT>
            <ACTUALQTY>${it.qty} ${escXml(it.uom)}</ACTUALQTY>
            <BILLEDQTY>${it.qty} ${escXml(it.uom)}</BILLEDQTY>
          </INVENTORYALLOCATIONS.LIST>`
        })
        .join('\n')
    : ''

  const entries: string[] = [
    ledgerEntryXml(partyName, pi.grandTotal),
    ledgerEntryXml(mapping.purchaseLedger, -pi.taxableAmount, inventoryXml),
  ]
  if (pi.cgstTotal > 0) entries.push(ledgerEntryXml(mapping.inputCgstLedger, -pi.cgstTotal))
  if (pi.sgstTotal > 0) entries.push(ledgerEntryXml(mapping.inputSgstLedger, -pi.sgstTotal))
  if (pi.igstTotal > 0) entries.push(ledgerEntryXml(mapping.inputIgstLedger, -pi.igstTotal))
  if (Math.abs(roundDiff) >= 0.005) {
    entries.push(ledgerEntryXml(mapping.roundOffLedger, -roundDiff))
  }

  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER REMOTEID="FDS-PUR-${escXml(pi.id)}" VCHTYPE="Purchase" ACTION="Create">
        <DATE>${tallyDate(pi.billDate)}</DATE>
        <GUID>FDS-PUR-${escXml(pi.id)}</GUID>
        <NARRATION>${escXml(`Purchase ${pi.billNumber} | Vendor Ref ${pi.supplierInvoiceNumber}`)}</NARRATION>
        <VOUCHERTYPENAME>Purchase</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escXml(pi.billNumber)}</VOUCHERNUMBER>
        <REFERENCE>${escXml(pi.supplierInvoiceNumber)}</REFERENCE>
        <PARTYLEDGERNAME>${escXml(partyName)}</PARTYLEDGERNAME>
        <PARTYNAME>${escXml(partyName)}</PARTYNAME>
        <PARTYGSTIN>${escXml(supplier?.gstin || '')}</PARTYGSTIN>
        <PERSISTEDVIEW>${mapping.includeInventory ? 'Invoice Voucher View' : 'Accounting Voucher View'}</PERSISTEDVIEW>
${entries.join('\n')}
      </VOUCHER>
    </TALLYMESSAGE>`
}

function buildReceiptVoucherXml(
  rcp: ReceiptEntry,
  customer: Customer | undefined,
  mapping: TallyLedgerMapping
): string {
  const partyName = customer?.name || 'Sundry Debtor'
  const bankOrCash = rcp.paymentMode === 'Cash' ? mapping.cashLedger : mapping.bankLedger
  const entries = [
    ledgerEntryXml(bankOrCash, -rcp.amountReceived),
    ledgerEntryXml(partyName, rcp.amountReceived),
  ]

  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER REMOTEID="FDS-RCP-${escXml(rcp.id)}" VCHTYPE="Receipt" ACTION="Create">
        <DATE>${tallyDate(rcp.date)}</DATE>
        <GUID>FDS-RCP-${escXml(rcp.id)}</GUID>
        <NARRATION>${escXml(`${rcp.paymentMode} Receipt ${rcp.transactionRef}${rcp.remarks ? ` | ${rcp.remarks}` : ''}`)}</NARRATION>
        <VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escXml(rcp.receiptNumber)}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${escXml(partyName)}</PARTYLEDGERNAME>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
${entries.join('\n')}
      </VOUCHER>
    </TALLYMESSAGE>`
}

function buildPaymentVoucherXml(
  sp: SupplierPaymentEntry,
  supplier: Supplier | undefined,
  mapping: TallyLedgerMapping
): string {
  const partyName = supplier?.name || 'Sundry Creditor'
  const bankOrCash = sp.paymentMode === 'Cash' ? mapping.cashLedger : mapping.bankLedger
  const entries = [
    ledgerEntryXml(partyName, -sp.amountPaid),
    ledgerEntryXml(bankOrCash, sp.amountPaid),
  ]

  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER REMOTEID="FDS-PAY-${escXml(sp.id)}" VCHTYPE="Payment" ACTION="Create">
        <DATE>${tallyDate(sp.date)}</DATE>
        <GUID>FDS-PAY-${escXml(sp.id)}</GUID>
        <NARRATION>${escXml(`${sp.paymentMode} Payment ${sp.transactionRef}`)}</NARRATION>
        <VOUCHERTYPENAME>Payment</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escXml(sp.voucherNumber)}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${escXml(partyName)}</PARTYLEDGERNAME>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
${entries.join('\n')}
      </VOUCHER>
    </TALLYMESSAGE>`
}

function buildCreditNoteVoucherXml(
  cn: CreditNote,
  customer: Customer | undefined,
  mapping: TallyLedgerMapping
): string {
  const partyName = customer?.name || 'Sundry Debtor'
  const entries: string[] = [
    ledgerEntryXml(partyName, cn.totalAmount),
    ledgerEntryXml(mapping.salesReturnLedger, -cn.taxableAmount),
  ]
  if (cn.cgstTotal > 0) entries.push(ledgerEntryXml(mapping.outputCgstLedger, -cn.cgstTotal))
  if (cn.sgstTotal > 0) entries.push(ledgerEntryXml(mapping.outputSgstLedger, -cn.sgstTotal))
  if (cn.igstTotal > 0) entries.push(ledgerEntryXml(mapping.outputIgstLedger, -cn.igstTotal))

  const roundDiff = round2(cn.totalAmount - (cn.taxableAmount + cn.cgstTotal + cn.sgstTotal + cn.igstTotal))
  if (Math.abs(roundDiff) >= 0.005) entries.push(ledgerEntryXml(mapping.roundOffLedger, -roundDiff))

  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER REMOTEID="FDS-CN-${escXml(cn.id)}" VCHTYPE="Credit Note" ACTION="Create">
        <DATE>${tallyDate(cn.date)}</DATE>
        <GUID>FDS-CN-${escXml(cn.id)}</GUID>
        <NARRATION>${escXml(`Credit Note ${cn.creditNoteNumber}${cn.invoiceNumber ? ` against ${cn.invoiceNumber}` : ''} | ${cn.reason}`)}</NARRATION>
        <VOUCHERTYPENAME>Credit Note</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escXml(cn.creditNoteNumber)}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${escXml(partyName)}</PARTYLEDGERNAME>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
${entries.join('\n')}
      </VOUCHER>
    </TALLYMESSAGE>`
}

function buildDebitNoteVoucherXml(
  dn: DebitNote,
  supplier: Supplier | undefined,
  mapping: TallyLedgerMapping
): string {
  const partyName = supplier?.name || 'Sundry Creditor'
  const entries: string[] = [
    ledgerEntryXml(partyName, -dn.totalAmount),
    ledgerEntryXml(mapping.purchaseReturnLedger, dn.taxableAmount),
  ]
  if (dn.cgstTotal > 0) entries.push(ledgerEntryXml(mapping.inputCgstLedger, dn.cgstTotal))
  if (dn.sgstTotal > 0) entries.push(ledgerEntryXml(mapping.inputSgstLedger, dn.sgstTotal))
  if (dn.igstTotal > 0) entries.push(ledgerEntryXml(mapping.inputIgstLedger, dn.igstTotal))

  const roundDiff = round2(dn.totalAmount - (dn.taxableAmount + dn.cgstTotal + dn.sgstTotal + dn.igstTotal))
  if (Math.abs(roundDiff) >= 0.005) entries.push(ledgerEntryXml(mapping.roundOffLedger, roundDiff))

  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER REMOTEID="FDS-DN-${escXml(dn.id)}" VCHTYPE="Debit Note" ACTION="Create">
        <DATE>${tallyDate(dn.date)}</DATE>
        <GUID>FDS-DN-${escXml(dn.id)}</GUID>
        <NARRATION>${escXml(`Debit Note ${dn.debitNoteNumber}${dn.purchaseBillNumber ? ` against ${dn.purchaseBillNumber}` : ''} | ${dn.reason}`)}</NARRATION>
        <VOUCHERTYPENAME>Debit Note</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${escXml(dn.debitNoteNumber)}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${escXml(partyName)}</PARTYLEDGERNAME>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
${entries.join('\n')}
      </VOUCHER>
    </TALLYMESSAGE>`
}

export interface TallyExportFilterOptions {
  selectedRowIds?: Set<string>
  customerId?: string
  vendorId?: string
  voucherTypeFilter?: string
}

export function generateTallyVouchersXML(
  state: ERPState,
  fromDate: string,
  toDate: string,
  mapping: TallyLedgerMapping,
  filters?: TallyExportFilterOptions
): { xml: string; voucherCount: number } {
  const customerMap = new Map(state.customers.map((c) => [c.id, c]))
  const supplierMap = new Map(state.suppliers.map((s) => [s.id, s]))
  const inRange = (d: string) => d >= fromDate && d <= toDate
  const isRowSelected = (rowId: string) => !filters?.selectedRowIds || filters.selectedRowIds.has(rowId)
  const typeMatch = (vt: string) => !filters?.voucherTypeFilter || filters.voucherTypeFilter === 'ALL' || filters.voucherTypeFilter === vt

  const messages: string[] = []

  if (mapping.voucherTypes.sales && typeMatch('Sales')) {
    state.salesInvoices
      .filter(
        (i) =>
          i.status !== 'Cancelled' &&
          inRange(i.invoiceDate) &&
          (!filters?.customerId || filters.customerId === 'ALL' || i.customerId === filters.customerId) &&
          isRowSelected(`SI-${i.id}`)
      )
      .forEach((inv) => messages.push(buildSalesVoucherXml(inv, customerMap.get(inv.customerId), mapping)))
  }

  if (mapping.voucherTypes.purchase && typeMatch('Purchase')) {
    state.purchaseInvoices
      .filter(
        (p) =>
          p.status !== 'Reversed' &&
          inRange(p.billDate) &&
          (!filters?.vendorId || filters.vendorId === 'ALL' || p.supplierId === filters.vendorId) &&
          isRowSelected(`PI-${p.id}`)
      )
      .forEach((pi) => messages.push(buildPurchaseVoucherXml(pi, supplierMap.get(pi.supplierId), mapping)))
  }

  if (mapping.voucherTypes.creditNote && typeMatch('Credit Note')) {
    state.creditNotes
      .filter(
        (cn) =>
          cn.status !== 'Cancelled' &&
          inRange(cn.date) &&
          (!filters?.customerId || filters.customerId === 'ALL' || cn.customerId === filters.customerId) &&
          isRowSelected(`CN-${cn.id}`)
      )
      .forEach((cn) => messages.push(buildCreditNoteVoucherXml(cn, customerMap.get(cn.customerId), mapping)))
  }

  if (mapping.voucherTypes.debitNote && typeMatch('Debit Note')) {
    state.debitNotes
      .filter(
        (dn) =>
          dn.status !== 'Cancelled' &&
          inRange(dn.date) &&
          (!filters?.vendorId || filters.vendorId === 'ALL' || dn.vendorId === filters.vendorId) &&
          isRowSelected(`DN-${dn.id}`)
      )
      .forEach((dn) => messages.push(buildDebitNoteVoucherXml(dn, supplierMap.get(dn.vendorId), mapping)))
  }

  if (mapping.voucherTypes.receipt && typeMatch('Receipt')) {
    state.receipts
      .filter(
        (r) =>
          inRange(r.date) &&
          (!filters?.customerId || filters.customerId === 'ALL' || r.customerId === filters.customerId) &&
          isRowSelected(`RC-${r.id}`)
      )
      .forEach((rcp) => messages.push(buildReceiptVoucherXml(rcp, customerMap.get(rcp.customerId), mapping)))
  }

  if (mapping.voucherTypes.payment && typeMatch('Payment')) {
    state.supplierPayments
      .filter(
        (sp) =>
          inRange(sp.date) &&
          (!filters?.vendorId || filters.vendorId === 'ALL' || sp.supplierId === filters.vendorId) &&
          isRowSelected(`PY-${sp.id}`)
      )
      .forEach((sp) => messages.push(buildPaymentVoucherXml(sp, supplierMap.get(sp.supplierId), mapping)))
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escXml(mapping.tallyCompanyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${messages.join('\n')}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`

  return { xml, voucherCount: messages.length }
}

function buildLedgerMasterXml(params: {
  name: string
  parent: string
  gstin?: string
  state?: string
  address?: string
  openingBalance?: number
}): string {
  const gstType = params.gstin ? 'Regular' : 'Unregistered'
  const open = params.openingBalance ? (-round2(params.openingBalance)).toFixed(2) : '0.00'
  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <LEDGER NAME="${escXml(params.name)}" ACTION="Create">
        <NAME.LIST>
          <NAME>${escXml(params.name)}</NAME>
        </NAME.LIST>
        <PARENT>${escXml(params.parent)}</PARENT>
        <ISBILLWISEON>Yes</ISBILLWISEON>
        ${params.address ? `<ADDRESS.LIST><ADDRESS>${escXml(params.address)}</ADDRESS></ADDRESS.LIST>` : ''}
        ${params.state ? `<LEDSTATENAME>${escXml(params.state)}</LEDSTATENAME>` : ''}
        ${params.gstin ? `<PARTYGSTIN>${escXml(params.gstin)}</PARTYGSTIN>` : ''}
        <GSTREGISTRATIONTYPE>${gstType}</GSTREGISTRATIONTYPE>
        <OPENINGBALANCE>${open}</OPENINGBALANCE>
      </LEDGER>
    </TALLYMESSAGE>`
}

function buildStockItemMasterXml(product: Product): string {
  const openVal = round2(product.currentStock * product.purchasePrice)
  return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <STOCKITEM NAME="${escXml(product.name)}" ACTION="Create">
        <NAME.LIST>
          <NAME>${escXml(product.name)}</NAME>
        </NAME.LIST>
        <PARENT>${escXml(product.category)}</PARENT>
        <BASEUNITS>${escXml(product.uom)}</BASEUNITS>
        <GSTAPPLICABLE>Applicable</GSTAPPLICABLE>
        <GSTTYPEOFSUPPLY>Goods</GSTTYPEOFSUPPLY>
        <HSNCODE>${escXml(product.hsnCode)}</HSNCODE>
        <GSTDETAILS.LIST>
          <APPLICABLEFROM>20260401</APPLICABLEFROM>
          <TAXABILITY>Taxable</TAXABILITY>
          <STATEWISEDETAILS.LIST>
            <STATENAME>Any</STATENAME>
            <RATEDETAILS.LIST>
              <GSTRATEDUTYHEAD>Integrated Tax</GSTRATEDUTYHEAD>
              <GSTRATE>${product.gstRate}</GSTRATE>
            </RATEDETAILS.LIST>
          </STATEWISEDETAILS.LIST>
        </GSTDETAILS.LIST>
        <OPENINGBALANCE>${product.currentStock} ${escXml(product.uom)}</OPENINGBALANCE>
        <OPENINGRATE>${product.purchasePrice.toFixed(2)}/${escXml(product.uom)}</OPENINGRATE>
        <OPENINGVALUE>-${openVal.toFixed(2)}</OPENINGVALUE>
      </STOCKITEM>
    </TALLYMESSAGE>`
}

export function generateTallyMastersXML(
  state: ERPState,
  mapping: TallyLedgerMapping,
  selectedPartyIds?: Set<string>
): { xml: string; ledgerCount: number; stockItemCount: number } {
  const messages: string[] = []

  const coreLedgers: Array<{ name: string; parent: string }> = [
    { name: mapping.salesLedger, parent: 'Sales Accounts' },
    { name: mapping.salesReturnLedger, parent: 'Sales Accounts' },
    { name: mapping.purchaseLedger, parent: 'Purchase Accounts' },
    { name: mapping.purchaseReturnLedger, parent: 'Purchase Accounts' },
    { name: mapping.outputCgstLedger, parent: 'Duties & Taxes' },
    { name: mapping.outputSgstLedger, parent: 'Duties & Taxes' },
    { name: mapping.outputIgstLedger, parent: 'Duties & Taxes' },
    { name: mapping.inputCgstLedger, parent: 'Duties & Taxes' },
    { name: mapping.inputSgstLedger, parent: 'Duties & Taxes' },
    { name: mapping.inputIgstLedger, parent: 'Duties & Taxes' },
    { name: mapping.roundOffLedger, parent: 'Indirect Expenses' },
    { name: mapping.bankLedger, parent: 'Bank Accounts' },
  ]
  coreLedgers.forEach((l) => messages.push(buildLedgerMasterXml(l)))

  const filteredCustomers = state.customers.filter(
    (c) => !selectedPartyIds || selectedPartyIds.has(c.id)
  )
  const filteredSuppliers = state.suppliers.filter(
    (s) => !selectedPartyIds || selectedPartyIds.has(s.id)
  )

  filteredCustomers.forEach((c) =>
    messages.push(
      buildLedgerMasterXml({
        name: c.name,
        parent: 'Sundry Debtors',
        gstin: c.gstin,
        state: c.state,
        address: c.billingAddress,
        openingBalance: c.openingBalance,
      })
    )
  )
  filteredSuppliers.forEach((s) =>
    messages.push(
      buildLedgerMasterXml({
        name: s.name,
        parent: 'Sundry Creditors',
        gstin: s.gstin,
        state: s.state,
        address: s.address,
        openingBalance: -s.openingBalance,
      })
    )
  )

  const uniqueUnits = Array.from(new Set(state.products.map((p) => p.uom)))
  uniqueUnits.forEach((u) => {
    messages.push(`    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <UNIT NAME="${escXml(u)}" ACTION="Create">
        <NAME>${escXml(u)}</NAME>
        <ISSIMPLEUNIT>Yes</ISSIMPLEUNIT>
      </UNIT>
    </TALLYMESSAGE>`)
  })

  const uniqueCategories = Array.from(new Set(state.products.map((p) => p.category)))
  uniqueCategories.forEach((cat) => {
    messages.push(`    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <STOCKGROUP NAME="${escXml(cat)}" ACTION="Create">
        <NAME.LIST>
          <NAME>${escXml(cat)}</NAME>
        </NAME.LIST>
        <PARENT/>
      </STOCKGROUP>
    </TALLYMESSAGE>`)
  })

  state.products.forEach((p) => messages.push(buildStockItemMasterXml(p)))

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escXml(mapping.tallyCompanyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${messages.join('\n')}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`

  return {
    xml,
    ledgerCount: coreLedgers.length + filteredCustomers.length + filteredSuppliers.length,
    stockItemCount: state.products.length,
  }
}

export function downloadXmlFile(xml: string, filename: string) {
  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.xml') ? filename : `${filename}.xml`
  a.click()
  URL.revokeObjectURL(url)
}

export function exportTallyImportWorkbook(
  state: ERPState,
  fromDate: string,
  toDate: string,
  mapping: TallyLedgerMapping,
  filters?: TallyExportFilterOptions
) {
  const customerMap = new Map(state.customers.map((c) => [c.id, c]))
  const supplierMap = new Map(state.suppliers.map((s) => [s.id, s]))
  const inRange = (d: string) => d >= fromDate && d <= toDate
  const isRowSelected = (rowId: string) => !filters?.selectedRowIds || filters.selectedRowIds.has(rowId)

  const sales = state.salesInvoices.filter(
    (i) =>
      i.status !== 'Cancelled' &&
      inRange(i.invoiceDate) &&
      (!filters?.customerId || filters.customerId === 'ALL' || i.customerId === filters.customerId) &&
      isRowSelected(`SI-${i.id}`)
  )
  const purchases = state.purchaseInvoices.filter(
    (p) =>
      p.status !== 'Reversed' &&
      inRange(p.billDate) &&
      (!filters?.vendorId || filters.vendorId === 'ALL' || p.supplierId === filters.vendorId) &&
      isRowSelected(`PI-${p.id}`)
  )
  const creditNotes = state.creditNotes.filter(
    (cn) =>
      cn.status !== 'Cancelled' &&
      inRange(cn.date) &&
      (!filters?.customerId || filters.customerId === 'ALL' || cn.customerId === filters.customerId) &&
      isRowSelected(`CN-${cn.id}`)
  )
  const debitNotes = state.debitNotes.filter(
    (dn) =>
      dn.status !== 'Cancelled' &&
      inRange(dn.date) &&
      (!filters?.vendorId || filters.vendorId === 'ALL' || dn.vendorId === filters.vendorId) &&
      isRowSelected(`DN-${dn.id}`)
  )
  const receipts = state.receipts.filter(
    (r) =>
      inRange(r.date) &&
      (!filters?.customerId || filters.customerId === 'ALL' || r.customerId === filters.customerId) &&
      isRowSelected(`RC-${r.id}`)
  )
  const payments = state.supplierPayments.filter(
    (sp) =>
      inRange(sp.date) &&
      (!filters?.vendorId || filters.vendorId === 'ALL' || sp.supplierId === filters.vendorId) &&
      isRowSelected(`PY-${sp.id}`)
  )

  const dayBookRows = [
    ...sales.map((i) => ({
      Date: i.invoiceDate,
      'Voucher No': i.invoiceNumber,
      'Voucher Type': 'Sales',
      'Party Ledger': customerMap.get(i.customerId)?.name || 'Sundry Debtor',
      'Contra Ledger': mapping.salesLedger,
      'Debit (Dr)': i.grandTotal,
      'Credit (Cr)': 0,
      Taxable: i.taxableAmount,
      CGST: i.cgstTotal,
      SGST: i.sgstTotal,
      IGST: i.igstTotal,
    })),
    ...purchases.map((p) => ({
      Date: p.billDate,
      'Voucher No': p.billNumber,
      'Voucher Type': 'Purchase',
      'Party Ledger': supplierMap.get(p.supplierId)?.name || 'Sundry Creditor',
      'Contra Ledger': mapping.purchaseLedger,
      'Debit (Dr)': 0,
      'Credit (Cr)': p.grandTotal,
      Taxable: p.taxableAmount,
      CGST: p.cgstTotal,
      SGST: p.sgstTotal,
      IGST: p.igstTotal,
    })),
    ...creditNotes.map((cn) => ({
      Date: cn.date,
      'Voucher No': cn.creditNoteNumber,
      'Voucher Type': 'Credit Note',
      'Party Ledger': customerMap.get(cn.customerId)?.name || 'Sundry Debtor',
      'Contra Ledger': mapping.salesReturnLedger,
      'Debit (Dr)': 0,
      'Credit (Cr)': cn.totalAmount,
      Taxable: cn.taxableAmount,
      CGST: cn.cgstTotal,
      SGST: cn.sgstTotal,
      IGST: cn.igstTotal,
    })),
    ...debitNotes.map((dn) => ({
      Date: dn.date,
      'Voucher No': dn.debitNoteNumber,
      'Voucher Type': 'Debit Note',
      'Party Ledger': supplierMap.get(dn.vendorId)?.name || 'Sundry Creditor',
      'Contra Ledger': mapping.purchaseReturnLedger,
      'Debit (Dr)': dn.totalAmount,
      'Credit (Cr)': 0,
      Taxable: dn.taxableAmount,
      CGST: dn.cgstTotal,
      SGST: dn.sgstTotal,
      IGST: dn.igstTotal,
    })),
    ...receipts.map((r) => ({
      Date: r.date,
      'Voucher No': r.receiptNumber,
      'Voucher Type': 'Receipt',
      'Party Ledger': customerMap.get(r.customerId)?.name || 'Sundry Debtor',
      'Contra Ledger': r.paymentMode === 'Cash' ? mapping.cashLedger : mapping.bankLedger,
      'Debit (Dr)': 0,
      'Credit (Cr)': r.amountReceived,
      Taxable: 0,
      CGST: 0,
      SGST: 0,
      IGST: 0,
    })),
    ...payments.map((sp) => ({
      Date: sp.date,
      'Voucher No': sp.voucherNumber,
      'Voucher Type': 'Payment',
      'Party Ledger': supplierMap.get(sp.supplierId)?.name || 'Sundry Creditor',
      'Contra Ledger': sp.paymentMode === 'Cash' ? mapping.cashLedger : mapping.bankLedger,
      'Debit (Dr)': sp.amountPaid,
      'Credit (Cr)': 0,
      Taxable: 0,
      CGST: 0,
      SGST: 0,
      IGST: 0,
    })),
  ].sort((a, b) => b.Date.localeCompare(a.Date))

  const customerLedgers = state.customers.map((c) => ({
    'Ledger Name': c.name,
    'Under Group': 'Sundry Debtors',
    GSTIN: c.gstin || 'Unregistered',
    State: c.state,
    Address: c.billingAddress,
    'Opening Balance': c.openingBalance,
  }))

  const vendorLedgers = state.suppliers.map((s) => ({
    'Ledger Name': s.name,
    'Under Group': 'Sundry Creditors',
    GSTIN: s.gstin,
    State: s.state,
    Address: s.address,
    'Opening Balance': -s.openingBalance,
  }))

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dayBookRows), 'Tally Vouchers')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(customerLedgers), 'Customer Ledgers')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(vendorLedgers), 'Vendor Ledgers')
  XLSX.writeFile(wb, `fds-tally-export-${fromDate}-to-${toDate}.xlsx`)
}
