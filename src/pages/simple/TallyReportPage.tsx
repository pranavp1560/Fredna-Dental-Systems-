import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  HelpCircle,
  Printer,
  Settings2,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR } from '@/lib/formatters'
import { round2 } from '@/lib/erp-engine'
import {
  downloadXmlFile,
  exportTallyImportWorkbook,
  generateTallyMastersXML,
  generateTallyVouchersXML,
  getDefaultTallyMapping,
  type TallyLedgerMapping,
} from '@/lib/tally-export'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface TallyDayBookRow {
  id: string
  date: string
  voucherNo: string
  voucherType: 'Sales' | 'Purchase' | 'Receipt' | 'Payment' | 'Credit Note'
  partyLedger: string
  contraLedger: string
  gstin: string
  debit: number
  credit: number
}

export function TallyReportPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')
  const [mapping, setMapping] = useState<TallyLedgerMapping>(() =>
    getDefaultTallyMapping(state.companySettings)
  )
  const [showMapping, setShowMapping] = useState(false)
  const [previewKind, setPreviewKind] = useState<'vouchers' | 'masters' | null>(null)

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])

  const inRange = (d: string) => d >= fromDate && d <= toDate

  const salesRows = useMemo(
    () =>
      state.salesInvoices.filter(
        (i) => i.status !== 'Cancelled' && inRange(i.invoiceDate)
      ),
    [state.salesInvoices, fromDate, toDate]
  )

  const purchaseRows = useMemo(
    () => state.purchaseInvoices.filter((p) => inRange(p.billDate)),
    [state.purchaseInvoices, fromDate, toDate]
  )

  const receiptRows = useMemo(
    () => state.receipts.filter((r) => inRange(r.date)),
    [state.receipts, fromDate, toDate]
  )

  const paymentRows = useMemo(
    () => state.supplierPayments.filter((sp) => inRange(sp.date)),
    [state.supplierPayments, fromDate, toDate]
  )

  const creditNoteRows = useMemo(
    () => state.creditNotes.filter((cn) => inRange(cn.date)),
    [state.creditNotes, fromDate, toDate]
  )

  const dayBookRows = useMemo<TallyDayBookRow[]>(() => {
    const rows: TallyDayBookRow[] = []

    if (mapping.voucherTypes.sales) {
      salesRows.forEach((i) => {
        const c = customerMap.get(i.customerId)
        rows.push({
          id: `SI-${i.id}`,
          date: i.invoiceDate,
          voucherNo: i.invoiceNumber,
          voucherType: 'Sales',
          partyLedger: c?.name || 'Sundry Debtor',
          contraLedger: mapping.salesLedger,
          gstin: c?.gstin || 'Unregistered',
          debit: i.grandTotal,
          credit: 0,
        })
      })
    }

    if (mapping.voucherTypes.purchase) {
      purchaseRows.forEach((p) => {
        const s = supplierMap.get(p.supplierId)
        rows.push({
          id: `PI-${p.id}`,
          date: p.billDate,
          voucherNo: p.billNumber,
          voucherType: 'Purchase',
          partyLedger: s?.name || 'Sundry Creditor',
          contraLedger: mapping.purchaseLedger,
          gstin: s?.gstin || '-',
          debit: 0,
          credit: p.grandTotal,
        })
      })
    }

    if (mapping.voucherTypes.receipt) {
      receiptRows.forEach((r) => {
        const c = customerMap.get(r.customerId)
        rows.push({
          id: `RC-${r.id}`,
          date: r.date,
          voucherNo: r.receiptNumber,
          voucherType: 'Receipt',
          partyLedger: c?.name || 'Sundry Debtor',
          contraLedger: r.paymentMode === 'Cash' ? mapping.cashLedger : mapping.bankLedger,
          gstin: c?.gstin || '-',
          debit: 0,
          credit: r.amountReceived,
        })
      })
    }

    if (mapping.voucherTypes.payment) {
      paymentRows.forEach((sp) => {
        const s = supplierMap.get(sp.supplierId)
        rows.push({
          id: `PY-${sp.id}`,
          date: sp.date,
          voucherNo: sp.voucherNumber,
          voucherType: 'Payment',
          partyLedger: s?.name || 'Sundry Creditor',
          contraLedger: sp.paymentMode === 'Cash' ? mapping.cashLedger : mapping.bankLedger,
          gstin: s?.gstin || '-',
          debit: sp.amountPaid,
          credit: 0,
        })
      })
    }

    if (mapping.voucherTypes.creditNote) {
      creditNoteRows.forEach((cn) => {
        const c = customerMap.get(cn.customerId)
        rows.push({
          id: `CN-${cn.id}`,
          date: cn.date,
          voucherNo: cn.creditNoteNumber,
          voucherType: 'Credit Note',
          partyLedger: c?.name || 'Sundry Debtor',
          contraLedger: mapping.salesReturnLedger,
          gstin: c?.gstin || '-',
          debit: 0,
          credit: cn.totalAmount,
        })
      })
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date))
  }, [
    salesRows,
    purchaseRows,
    receiptRows,
    paymentRows,
    creditNoteRows,
    customerMap,
    supplierMap,
    mapping,
  ])

  const mastersSummary = useMemo(
    () => [
      ...state.customers.map((c) => ({
        id: c.id,
        name: c.name,
        group: 'Sundry Debtors',
        gstin: c.gstin || 'Unregistered',
        state: c.state,
        opening: c.openingBalance,
      })),
      ...state.suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        group: 'Sundry Creditors',
        gstin: s.gstin,
        state: s.state,
        opening: s.openingBalance,
      })),
    ],
    [state.customers, state.suppliers]
  )

  const salesTotal = useMemo(
    () => round2(salesRows.reduce((s, i) => s + i.grandTotal, 0)),
    [salesRows]
  )
  const salesGstTotal = useMemo(
    () => round2(salesRows.reduce((s, i) => s + i.cgstTotal + i.sgstTotal + i.igstTotal, 0)),
    [salesRows]
  )

  const previewData = useMemo(() => {
    if (previewKind === 'masters') {
      const res = generateTallyMastersXML(state, mapping)
      return {
        title: 'TallyPrime / Tally.ERP 9 — Masters XML Preview',
        subtitle: `${res.ledgerCount} Ledgers + ${res.stockItemCount} FDS Stock Items`,
        xml: res.xml,
        filename: 'fds-tally-masters.xml',
      }
    }
    if (previewKind === 'vouchers') {
      const res = generateTallyVouchersXML(state, fromDate, toDate, mapping)
      return {
        title: 'TallyPrime / Tally.ERP 9 — Vouchers XML Preview',
        subtitle: `${res.voucherCount} Balanced Double-Entry Vouchers (${fromDate} to ${toDate})`,
        xml: res.xml,
        filename: `fds-tally-vouchers-${fromDate}-to-${toDate}.xml`,
      }
    }
    return null
  }, [previewKind, state, fromDate, toDate, mapping])

  const handleDownloadMastersXML = () => {
    const { xml, ledgerCount, stockItemCount } = generateTallyMastersXML(state, mapping)
    downloadXmlFile(xml, 'fds-tally-masters.xml')
    notify(
      'Tally Masters XML Downloaded',
      `Exported ${ledgerCount} ledgers and ${stockItemCount} FDS stock items for direct Tally import.`
    )
  }

  const handleDownloadVouchersXML = () => {
    const { xml, voucherCount } = generateTallyVouchersXML(state, fromDate, toDate, mapping)
    if (voucherCount === 0) {
      notify('No Vouchers Selected', 'Select at least one voucher type or widen the date range.', 'warning')
      return
    }
    downloadXmlFile(xml, `fds-tally-vouchers-${fromDate}-to-${toDate}.xml`)
    notify(
      'Tally Vouchers XML Downloaded',
      `Exported ${voucherCount} balanced vouchers ready for Gateway of Tally → Import → Vouchers.`
    )
  }

  const handleDownloadExcel = () => {
    exportTallyImportWorkbook(state, fromDate, toDate, mapping)
    notify(
      'Tally Excel Workbook Downloaded',
      'Exported Day Book, Sales Register, Purchase Register, Ledger Masters & Stock Summary (.xlsx).'
    )
  }

  const toggleVoucherType = (key: keyof TallyLedgerMapping['voucherTypes']) => {
    setMapping((prev) => ({
      ...prev,
      voucherTypes: {
        ...prev.voucherTypes,
        [key]: !prev.voucherTypes[key],
      },
    }))
  }

  const dayBookCols: ColumnDef<TallyDayBookRow>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      key: 'vno',
      header: 'Voucher #',
      sortValue: (r) => r.voucherNo,
      render: (r) => <span className="font-mono font-semibold text-navy-900">{r.voucherNo}</span>,
    },
    {
      key: 'vtype',
      header: 'Type',
      render: (r) => (
        <Badge
          variant={
            r.voucherType === 'Sales'
              ? 'blue'
              : r.voucherType === 'Receipt'
                ? 'green'
                : r.voucherType === 'Purchase'
                  ? 'orange'
                  : 'default'
          }
        >
          {r.voucherType}
        </Badge>
      ),
    },
    {
      key: 'party',
      header: 'Party / Ledger',
      sortValue: (r) => r.partyLedger,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.partyLedger}</div>
          <div className="text-[10px] text-slate-500">
            Contra: {r.contraLedger} {r.gstin !== '-' ? `• ${r.gstin}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'dr',
      header: 'Debit (₹)',
      align: 'right',
      sortValue: (r) => r.debit,
      render: (r) => (r.debit > 0 ? <span className="font-semibold">{formatINR(r.debit)}</span> : '-'),
    },
    {
      key: 'cr',
      header: 'Credit (₹)',
      align: 'right',
      sortValue: (r) => r.credit,
      render: (r) => (r.credit > 0 ? <span className="font-semibold">{formatINR(r.credit)}</span> : '-'),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tally Report & Direct Tally Import"
        subtitle="Generate balanced TallyPrime / Tally.ERP 9 XML files (Masters + Vouchers) and Tally-ready Excel registers"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleDownloadMastersXML}>
              <FileCode2 className="h-3.5 w-3.5" /> Export Masters XML
            </Button>
            <Button variant="accent" size="sm" onClick={handleDownloadVouchersXML}>
              <FileCode2 className="h-3.5 w-3.5" /> Export Vouchers XML
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadExcel}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export Tally Excel
            </Button>
            <Button size="sm" variant="outline" onClick={() => setPreviewKind('vouchers')}>
              <Eye className="h-3.5 w-3.5" /> Preview XML
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Vouchers Ready for Tally
            </div>
            <div className="mt-1 text-2xl font-bold text-navy-900">{dayBookRows.length}</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {salesRows.length} Sales • {purchaseRows.length} Purchase • {receiptRows.length + paymentRows.length} Cash/Bank
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              GST Sales Value (Selected)
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{formatINR(salesTotal)}</div>
            <div className="mt-0.5 text-[11px] text-slate-500">Includes {formatINR(salesGstTotal)} GST</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Tally Masters Included
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {mastersSummary.length + 11 + state.products.length}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {mastersSummary.length} Party Ledgers • {state.products.length} FDS Stock Items
            </div>
          </CardContent>
        </Card>
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Double-Entry Integrity
            </div>
            <div className="mt-1 text-xl font-bold text-emerald-800">Dr = Cr Balanced</div>
            <div className="mt-0.5 text-[11px] text-emerald-700">
              CGST / SGST / IGST & Round Off auto-matched
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Tally Mapping Bar */}
      <Card className="no-print">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">Period:</span>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-8 w-36"
              />
              <span className="text-slate-400">to</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-8 w-36"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {(
                [
                  ['sales', 'Sales'],
                  ['purchase', 'Purchase'],
                  ['receipt', 'Receipts'],
                  ['payment', 'Payments'],
                  ['creditNote', 'Credit Notes'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={mapping.voucherTypes[key]}
                    onChange={() => toggleVoucherType(key)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-medium text-slate-700">{label}</span>
                </label>
              ))}

              <label className="inline-flex cursor-pointer items-center gap-1.5 border-l border-slate-200 pl-3">
                <input
                  type="checkbox"
                  checked={mapping.includeInventory}
                  onChange={(e) => setMapping({ ...mapping, includeInventory: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span className="font-medium text-slate-700">Item-Wise Inventory</span>
              </label>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowMapping((s) => !s)}
              >
                <Settings2 className="h-3.5 w-3.5" />
                Ledger Mapping
                {showMapping ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>

          {showMapping && (
            <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-3 lg:grid-cols-4 text-xs">
              <div>
                <label className="font-medium text-slate-600">Tally Company Name</label>
                <Input
                  value={mapping.tallyCompanyName}
                  onChange={(e) => setMapping({ ...mapping, tallyCompanyName: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Sales Ledger</label>
                <Input
                  value={mapping.salesLedger}
                  onChange={(e) => setMapping({ ...mapping, salesLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Purchase Ledger</label>
                <Input
                  value={mapping.purchaseLedger}
                  onChange={(e) => setMapping({ ...mapping, purchaseLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Bank Ledger</label>
                <Input
                  value={mapping.bankLedger}
                  onChange={(e) => setMapping({ ...mapping, bankLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Output CGST Ledger</label>
                <Input
                  value={mapping.outputCgstLedger}
                  onChange={(e) => setMapping({ ...mapping, outputCgstLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Output SGST Ledger</label>
                <Input
                  value={mapping.outputSgstLedger}
                  onChange={(e) => setMapping({ ...mapping, outputSgstLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Output IGST Ledger</label>
                <Input
                  value={mapping.outputIgstLedger}
                  onChange={(e) => setMapping({ ...mapping, outputIgstLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Round Off Ledger</label>
                <Input
                  value={mapping.roundOffLedger}
                  onChange={(e) => setMapping({ ...mapping, roundOffLedger: e.target.value })}
                  className="mt-1 h-8"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tally Data Tabs */}
      <Tabs defaultValue="daybook">
        <TabsList className="no-print">
          <TabsTrigger value="daybook">Day Book ({dayBookRows.length})</TabsTrigger>
          <TabsTrigger value="sales">GST Sales Register ({salesRows.length})</TabsTrigger>
          <TabsTrigger value="purchase">GST Purchase Register ({purchaseRows.length})</TabsTrigger>
          <TabsTrigger value="masters">Tally Masters ({mastersSummary.length})</TabsTrigger>
          <TabsTrigger value="guide" className="gap-1">
            <HelpCircle className="h-3.5 w-3.5" /> How to Import in Tally
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daybook">
          <DataTable data={dayBookRows} columns={dayBookCols} keyExtractor={(r) => r.id} pageSize={15} />
        </TabsContent>

        <TabsContent value="sales">
          <DataTable
            data={salesRows}
            keyExtractor={(i) => i.id}
            pageSize={15}
            columns={[
              { key: 'date', header: 'Date', sortValue: (i) => i.invoiceDate, render: (i) => formatDate(i.invoiceDate) },
              { key: 'inv', header: 'Voucher #', render: (i) => <span className="font-mono font-semibold text-navy-900">{i.invoiceNumber}</span> },
              {
                key: 'cust',
                header: 'Party Ledger & GSTIN',
                render: (i) => {
                  const c = customerMap.get(i.customerId)
                  return (
                    <div>
                      <div className="font-medium text-slate-900">{c?.name || '-'}</div>
                      <div className="text-[10px] font-mono text-slate-500">{c?.gstin || 'Unregistered'}</div>
                    </div>
                  )
                },
              },
              { key: 'pos', header: 'Place of Supply', render: (i) => i.placeOfSupply },
              { key: 'taxable', header: 'Taxable', align: 'right', render: (i) => formatINR(i.taxableAmount) },
              { key: 'cgst', header: 'CGST', align: 'right', render: (i) => formatINR(i.cgstTotal) },
              { key: 'sgst', header: 'SGST', align: 'right', render: (i) => formatINR(i.sgstTotal) },
              { key: 'igst', header: 'IGST', align: 'right', render: (i) => formatINR(i.igstTotal) },
              { key: 'tot', header: 'Grand Total', align: 'right', render: (i) => <span className="font-semibold">{formatINR(i.grandTotal)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="purchase">
          <DataTable
            data={purchaseRows}
            keyExtractor={(p) => p.id}
            pageSize={15}
            columns={[
              { key: 'date', header: 'Date', sortValue: (p) => p.billDate, render: (p) => formatDate(p.billDate) },
              { key: 'bill', header: 'Voucher #', render: (p) => <span className="font-mono font-semibold">{p.billNumber}</span> },
              { key: 'ref', header: 'Supplier Inv #', render: (p) => <span className="font-mono text-xs">{p.supplierInvoiceNumber}</span> },
              { key: 'sup', header: 'Supplier Ledger', render: (p) => supplierMap.get(p.supplierId)?.name || '-' },
              { key: 'taxable', header: 'Taxable', align: 'right', render: (p) => formatINR(p.taxableAmount) },
              { key: 'gst', header: 'Input GST', align: 'right', render: (p) => formatINR(round2(p.cgstTotal + p.sgstTotal + p.igstTotal)) },
              { key: 'tot', header: 'Total', align: 'right', render: (p) => <span className="font-semibold">{formatINR(p.grandTotal)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="masters" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs">
            <span>
              Includes <strong>{mastersSummary.length} Party Ledgers</strong>, <strong>11 Accounting/GST Ledgers</strong>, and <strong>{state.products.length} FDS Stock Items</strong> with HSN & GST rates.
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setPreviewKind('masters')}>
                <Eye className="h-3.5 w-3.5" /> Preview Masters XML
              </Button>
              <Button size="sm" variant="accent" onClick={handleDownloadMastersXML}>
                <Download className="h-3.5 w-3.5" /> Download Masters XML
              </Button>
            </div>
          </div>

          <DataTable
            data={mastersSummary}
            keyExtractor={(m) => m.id}
            pageSize={15}
            columns={[
              { key: 'name', header: 'Ledger Name (Exact in Tally)', render: (m) => <span className="font-medium text-slate-900">{m.name}</span> },
              { key: 'grp', header: 'Under Group', render: (m) => <Badge variant={m.group === 'Sundry Debtors' ? 'blue' : 'orange'}>{m.group}</Badge> },
              { key: 'gstin', header: 'GSTIN', render: (m) => <span className="font-mono text-xs">{m.gstin}</span> },
              { key: 'st', header: 'State', render: (m) => m.state },
              { key: 'op', header: 'Opening Balance', align: 'right', render: (m) => formatINR(m.opening) },
            ]}
          />
        </TabsContent>

        <TabsContent value="guide">
          <Card>
            <CardHeader>
              <CardTitle>Direct Import Steps in TallyPrime / Tally.ERP 9</CardTitle>
              <CardDescription>
                Follow these steps to import Fredna Dental Systems Masters and Vouchers directly into your Tally company.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-navy-900">Step 1: Verify Tally Company & Ledger Names</div>
                <p className="text-slate-600">
                  Open <strong>Ledger Mapping</strong> above and set <strong>Tally Company Name</strong> to match your exact company name in Tally (currently{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5">{mapping.tallyCompanyName}</code>).
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-navy-900">Step 2: Import Masters XML First</div>
                <p className="text-slate-600">
                  Click <strong>Export Masters XML</strong> to download <code className="rounded bg-slate-100 px-1 py-0.5">fds-tally-masters.xml</code>. In Tally, press <strong>Alt+O (Import) → Masters</strong> and select this file so all customer, supplier, tax ledgers, and 43 FDS stock items are created automatically.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-navy-900">Step 3: Import Vouchers XML</div>
                <p className="text-slate-600">
                  Click <strong>Export Vouchers XML</strong> to download the balanced voucher file. In Tally, go to <strong>Alt+O (Import) → Transactions / Vouchers</strong> and import the XML file. Each voucher includes a unique <code className="rounded bg-slate-100 px-1 py-0.5">GUID</code> to prevent duplicate entries.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-navy-900">Step 4: Verify Day Book & GSTR-1</div>
                <p className="text-slate-600">
                  Check <strong>Gateway of Tally → Display More Reports → Day Book</strong> and <strong>GST Reports → GSTR-1</strong> to confirm all invoices, CGST/SGST/IGST ledgers, and stock quantities match. You can also export the <strong>Tally Excel (.xlsx)</strong> workbook for CA reconciliation.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* XML Preview Modal */}
      <Dialog open={Boolean(previewData)} onOpenChange={(o) => !o && setPreviewKind(null)}>
        <DialogContent className="max-w-4xl">
          {previewData && (
            <>
              <DialogHeader>
                <DialogTitle>{previewData.title}</DialogTitle>
                <DialogDescription>{previewData.subtitle}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={previewKind === 'vouchers' ? 'default' : 'outline'}
                    onClick={() => setPreviewKind('vouchers')}
                  >
                    Vouchers XML
                  </Button>
                  <Button
                    size="sm"
                    variant={previewKind === 'masters' ? 'default' : 'outline'}
                    onClick={() => setPreviewKind('masters')}
                  >
                    Masters XML
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard?.writeText(previewData.xml)
                      notify('Copied XML', 'Tally XML copied to clipboard.')
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy XML
                  </Button>
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => {
                      downloadXmlFile(previewData.xml, previewData.filename)
                      notify('Downloaded XML', `${previewData.filename} saved.`)
                    }}
                  >
                    <Download className="h-3.5 w-3.5" /> Download XML
                  </Button>
                </div>
              </div>
              <pre className="max-h-[55vh] overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                {previewData.xml.slice(0, 12000)}
                {previewData.xml.length > 12000 ? '\n\n... (preview truncated; download XML for full output)' : ''}
              </pre>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
