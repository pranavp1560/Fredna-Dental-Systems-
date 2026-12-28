import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  Printer,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { round2 } from '@/lib/erp-engine'
import { exportToCSV } from '@/lib/export-utils'
import {
  downloadXmlFile,
  exportTallyImportWorkbook,
  generateTallyMastersXML,
  generateTallyVouchersXML,
  getDefaultTallyMapping,
  type TallyLedgerMapping,
} from '@/lib/tally-export'
import { PageHeader } from '@/components/shared/PageHeader'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface TallyVoucherRow {
  id: string
  date: string
  voucherNo: string
  voucherType: 'Sales' | 'Purchase' | 'Credit Note' | 'Debit Note' | 'Receipt' | 'Payment'
  partyLedger: string
  gstin: string
  taxable: number
  gst: number
  debit: number
  credit: number
}

export function TallyReportsPage() {
  const { state, can, recordDownload, notify } = useERP()

  const [fromDate, setFromDate] = useState(state.companySettings.financialYearStart || '2026-04-01')
  const [toDate, setToDate] = useState(state.companySettings.financialYearEnd || '2027-03-31')
  const [voucherTypeFilter, setVoucherTypeFilter] = useState('ALL')
  const [customerFilter, setCustomerFilter] = useState('ALL')
  const [vendorFilter, setVendorFilter] = useState('ALL')
  const [selectedVoucherIds, setSelectedVoucherIds] = useState<Set<string>>(new Set())
  const [selectedLedgerIds, setSelectedLedgerIds] = useState<Set<string>>(new Set())
  const [mapping, setMapping] = useState<TallyLedgerMapping>(() =>
    getDefaultTallyMapping(state.companySettings)
  )
  const [previewKind, setPreviewKind] = useState<'vouchers' | 'masters' | null>(null)

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])
  const inRange = (d: string) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate)

  const voucherRows = useMemo<TallyVoucherRow[]>(() => {
    const rows: TallyVoucherRow[] = []

    if (voucherTypeFilter === 'ALL' || voucherTypeFilter === 'Sales') {
      state.salesInvoices
        .filter(
          (i) =>
            i.status !== 'Cancelled' &&
            inRange(i.invoiceDate) &&
            (customerFilter === 'ALL' || i.customerId === customerFilter) &&
            vendorFilter === 'ALL'
        )
        .forEach((i) => {
          const c = customerMap.get(i.customerId)
          rows.push({
            id: `SI-${i.id}`,
            date: i.invoiceDate,
            voucherNo: i.invoiceNumber,
            voucherType: 'Sales',
            partyLedger: c?.name || 'Sundry Debtor',
            gstin: c?.gstin || 'Unregistered',
            taxable: i.taxableAmount,
            gst: round2(i.cgstTotal + i.sgstTotal + i.igstTotal),
            debit: i.grandTotal,
            credit: 0,
          })
        })
    }

    if (voucherTypeFilter === 'ALL' || voucherTypeFilter === 'Purchase') {
      state.purchaseInvoices
        .filter(
          (p) =>
            p.status !== 'Reversed' &&
            inRange(p.billDate) &&
            (vendorFilter === 'ALL' || p.supplierId === vendorFilter) &&
            customerFilter === 'ALL'
        )
        .forEach((p) => {
          const s = supplierMap.get(p.supplierId)
          rows.push({
            id: `PI-${p.id}`,
            date: p.billDate,
            voucherNo: p.billNumber,
            voucherType: 'Purchase',
            partyLedger: s?.name || 'Sundry Creditor',
            gstin: s?.gstin || '-',
            taxable: p.taxableAmount,
            gst: round2(p.cgstTotal + p.sgstTotal + p.igstTotal),
            debit: 0,
            credit: p.grandTotal,
          })
        })
    }

    if (voucherTypeFilter === 'ALL' || voucherTypeFilter === 'Credit Note') {
      state.creditNotes
        .filter(
          (cn) =>
            cn.status !== 'Cancelled' &&
            inRange(cn.date) &&
            (customerFilter === 'ALL' || cn.customerId === customerFilter) &&
            vendorFilter === 'ALL'
        )
        .forEach((cn) => {
          const c = customerMap.get(cn.customerId)
          rows.push({
            id: `CN-${cn.id}`,
            date: cn.date,
            voucherNo: cn.creditNoteNumber,
            voucherType: 'Credit Note',
            partyLedger: c?.name || 'Sundry Debtor',
            gstin: c?.gstin || '-',
            taxable: cn.taxableAmount,
            gst: round2(cn.cgstTotal + cn.sgstTotal + cn.igstTotal),
            debit: 0,
            credit: cn.totalAmount,
          })
        })
    }

    if (voucherTypeFilter === 'ALL' || voucherTypeFilter === 'Debit Note') {
      state.debitNotes
        .filter(
          (dn) =>
            dn.status !== 'Cancelled' &&
            inRange(dn.date) &&
            (vendorFilter === 'ALL' || dn.vendorId === vendorFilter) &&
            customerFilter === 'ALL'
        )
        .forEach((dn) => {
          const s = supplierMap.get(dn.vendorId)
          rows.push({
            id: `DN-${dn.id}`,
            date: dn.date,
            voucherNo: dn.debitNoteNumber,
            voucherType: 'Debit Note',
            partyLedger: s?.name || 'Sundry Creditor',
            gstin: s?.gstin || '-',
            taxable: dn.taxableAmount,
            gst: round2(dn.cgstTotal + dn.sgstTotal + dn.igstTotal),
            debit: dn.totalAmount,
            credit: 0,
          })
        })
    }

    if (voucherTypeFilter === 'ALL' || voucherTypeFilter === 'Receipt') {
      state.receipts
        .filter(
          (r) =>
            inRange(r.date) &&
            (customerFilter === 'ALL' || r.customerId === customerFilter) &&
            vendorFilter === 'ALL'
        )
        .forEach((r) => {
          const c = customerMap.get(r.customerId)
          rows.push({
            id: `RC-${r.id}`,
            date: r.date,
            voucherNo: r.receiptNumber,
            voucherType: 'Receipt',
            partyLedger: c?.name || 'Sundry Debtor',
            gstin: c?.gstin || '-',
            taxable: 0,
            gst: 0,
            debit: 0,
            credit: r.amountReceived,
          })
        })
    }

    if (voucherTypeFilter === 'ALL' || voucherTypeFilter === 'Payment') {
      state.supplierPayments
        .filter(
          (sp) =>
            inRange(sp.date) &&
            (vendorFilter === 'ALL' || sp.supplierId === vendorFilter) &&
            customerFilter === 'ALL'
        )
        .forEach((sp) => {
          const s = supplierMap.get(sp.supplierId)
          rows.push({
            id: `PY-${sp.id}`,
            date: sp.date,
            voucherNo: sp.voucherNumber,
            voucherType: 'Payment',
            partyLedger: s?.name || 'Sundry Creditor',
            gstin: s?.gstin || '-',
            taxable: 0,
            gst: 0,
            debit: sp.amountPaid,
            credit: 0,
          })
        })
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date))
  }, [
    state,
    voucherTypeFilter,
    customerFilter,
    vendorFilter,
    fromDate,
    toDate,
    customerMap,
    supplierMap,
  ])

  const ledgerRows = useMemo(
    () => [
      ...state.customers
        .filter((c) => customerFilter === 'ALL' || c.id === customerFilter)
        .map((c) => ({
          id: c.id,
          name: c.name,
          group: 'Sundry Debtors (Customer)',
          gstin: c.gstin || 'Unregistered',
          state: c.state,
          opening: c.openingBalance,
        })),
      ...state.suppliers
        .filter((s) => vendorFilter === 'ALL' || s.id === vendorFilter)
        .map((s) => ({
          id: s.id,
          name: s.name,
          group: 'Sundry Creditors (Vendor)',
          gstin: s.gstin,
          state: s.state,
          opening: s.openingBalance,
        })),
    ],
    [state.customers, state.suppliers, customerFilter, vendorFilter]
  )

  const filterOpts = useMemo(
    () => ({
      selectedRowIds:
        selectedVoucherIds.size > 0
          ? selectedVoucherIds
          : new Set(voucherRows.map((r) => r.id)),
      customerId: customerFilter,
      vendorId: vendorFilter,
      voucherTypeFilter,
    }),
    [selectedVoucherIds, voucherRows, customerFilter, vendorFilter, voucherTypeFilter]
  )

  const handleExportVouchersXML = () => {
    const { xml, voucherCount } = generateTallyVouchersXML(state, fromDate, toDate, mapping, filterOpts)
    if (voucherCount === 0) {
      notify('No Vouchers Selected', 'Select or filter at least one voucher.', 'warning')
      return
    }
    const fname = `fds-tally-vouchers-${toISODate()}.xml`
    downloadXmlFile(xml, fname)
    recordDownload({
      fileName: fname,
      fileType: 'Tally XML',
      module: 'Tally Reports / Exports',
      recordCount: voucherCount,
      downloadKind: 'text',
      payload: xml,
    })
    notify('Tally Vouchers XML Exported', `${voucherCount} Tally-compatible vouchers exported & saved to Downloads.`)
  }

  const handleExportMastersXML = () => {
    const partyIds =
      selectedLedgerIds.size > 0 ? selectedLedgerIds : new Set(ledgerRows.map((l) => l.id))
    const { xml, ledgerCount, stockItemCount } = generateTallyMastersXML(state, mapping, partyIds)
    const fname = `fds-tally-masters-${toISODate()}.xml`
    downloadXmlFile(xml, fname)
    recordDownload({
      fileName: fname,
      fileType: 'Tally XML',
      module: 'Tally Reports / Exports',
      recordCount: ledgerCount + stockItemCount,
      downloadKind: 'text',
      payload: xml,
    })
    notify('Tally Masters XML Exported', `Exported ${ledgerCount} ledgers + ${stockItemCount} stock items.`)
  }

  const handleExportExcel = () => {
    exportTallyImportWorkbook(state, fromDate, toDate, mapping, filterOpts)
    const count = selectedVoucherIds.size > 0 ? selectedVoucherIds.size : voucherRows.length
    recordDownload({
      fileName: `fds-tally-export-${fromDate}-to-${toDate}.xlsx`,
      fileType: 'Excel Export',
      module: 'Tally Reports / Exports',
      recordCount: count,
      downloadKind: 'excel-json',
      payload: JSON.stringify(
        voucherRows
          .filter((r) => filterOpts.selectedRowIds.has(r.id))
          .map((r) => ({
            Date: r.date,
            'Voucher No': r.voucherNo,
            'Voucher Type': r.voucherType,
            'Party Ledger': r.partyLedger,
            GSTIN: r.gstin,
            Taxable: r.taxable,
            GST: r.gst,
            Debit: r.debit,
            Credit: r.credit,
          }))
      ),
    })
    notify('Tally Excel Downloaded', `Exported ${count} selected/filtered vouchers & ledgers.`)
  }

  const handleExportCSV = () => {
    const target = voucherRows.filter((r) => filterOpts.selectedRowIds.has(r.id))
    const rows = target.map((r) => ({
      Date: r.date,
      'Voucher No': r.voucherNo,
      'Voucher Type': r.voucherType,
      'Party Ledger': r.partyLedger,
      GSTIN: r.gstin,
      Taxable: r.taxable,
      GST: r.gst,
      Debit: r.debit,
      Credit: r.credit,
    }))
    const fname = `fds-tally-vouchers-${toISODate()}.csv`
    const csv = exportToCSV(rows, fname)
    recordDownload({
      fileName: fname,
      fileType: 'CSV Export',
      module: 'Tally Reports / Exports',
      recordCount: rows.length,
      downloadKind: 'text',
      payload: csv,
    })
    notify('Tally CSV Downloaded', `Exported ${rows.length} rows to CSV.`)
  }

  const previewData = useMemo(() => {
    if (previewKind === 'vouchers') {
      const res = generateTallyVouchersXML(state, fromDate, toDate, mapping, filterOpts)
      return { title: 'Tally Vouchers XML Preview', sub: `${res.voucherCount} Vouchers`, xml: res.xml }
    }
    if (previewKind === 'masters') {
      const partyIds =
        selectedLedgerIds.size > 0 ? selectedLedgerIds : new Set(ledgerRows.map((l) => l.id))
      const res = generateTallyMastersXML(state, mapping, partyIds)
      return {
        title: 'Tally Ledgers & Stock Masters XML Preview',
        sub: `${res.ledgerCount} Ledgers + ${res.stockItemCount} Stock Items`,
        xml: res.xml,
      }
    }
    return null
  }, [previewKind, state, fromDate, toDate, mapping, filterOpts, selectedLedgerIds, ledgerRows])

  const voucherCols: ColumnDef<TallyVoucherRow>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    { key: 'vno', header: 'Voucher #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.voucherNo}</span> },
    {
      key: 'vtype',
      header: 'Voucher Type',
      render: (r) => (
        <Badge
          variant={
            r.voucherType === 'Sales'
              ? 'blue'
              : r.voucherType === 'Purchase'
                ? 'orange'
                : r.voucherType === 'Credit Note' || r.voucherType === 'Receipt'
                  ? 'green'
                  : 'purple'
          }
        >
          {r.voucherType}
        </Badge>
      ),
    },
    {
      key: 'party',
      header: 'Party Ledger & GSTIN',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.partyLedger}</div>
          <div className="text-[10px] font-mono text-slate-500">{r.gstin}</div>
        </div>
      ),
    },
    { key: 'tax', header: 'Taxable', align: 'right', render: (r) => (r.taxable ? formatINR(r.taxable) : '-') },
    { key: 'gst', header: 'GST', align: 'right', render: (r) => (r.gst ? formatINR(r.gst) : '-') },
    { key: 'dr', header: 'Debit (₹)', align: 'right', render: (r) => (r.debit ? formatINR(r.debit) : '-') },
    { key: 'cr', header: 'Credit (₹)', align: 'right', render: (r) => (r.credit ? formatINR(r.credit) : '-') },
  ]

  return (
    <div className="space-y-4">
      {/* Print-Only Official FDS Report Header */}
      <div className="hidden print-only border-b-2 border-brand-blue pb-3 mb-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div className="border-l border-brand-border pl-3">
              <div className="text-sm font-bold text-brand-blue">{state.companySettings.companyName}</div>
              <div className="text-[11px] text-brand-text-secondary">
                Tally Reports / Exports • {formatDate(fromDate)} to {formatDate(toDate)}
              </div>
            </div>
          </div>
          <div className="text-right text-[10px] text-brand-text-secondary">
            <div>GSTIN: {state.companySettings.gstin}</div>
            <div>Printed: {formatDate(toISODate())}</div>
          </div>
        </div>
      </div>

      <PageHeader
        title="Tally Reports / Direct Tally Exports"
        subtitle="Export TallyPrime / Tally.ERP 9 compatible XML (Sales, Purchase, Credit/Debit Notes, Receipts, Payments & Customer/Vendor Ledgers) and Excel/CSV"
        actions={
          can('tally', 'export') ? (
            <>
              <Button variant="outline" size="sm" onClick={handleExportMastersXML}>
                <FileCode2 className="h-3.5 w-3.5" /> Masters XML
              </Button>
              <Button variant="accent" size="sm" onClick={handleExportVouchersXML}>
                <FileCode2 className="h-3.5 w-3.5" /> Export Tally XML {selectedVoucherIds.size > 0 ? `(${selectedVoucherIds.size})` : ''}
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportExcel}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportCSV}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPreviewKind('vouchers')}>
                <Eye className="h-3.5 w-3.5" /> Preview XML
              </Button>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </>
          ) : null
        }
      />

      {/* Filters */}
      <Card className="no-print">
        <CardContent className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-6 text-xs">
          <div>
            <label className="text-[11px] font-medium text-slate-500">From Date</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">To Date</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Voucher Type</label>
            <Select value={voucherTypeFilter} onChange={(e) => setVoucherTypeFilter(e.target.value)} className="h-8">
              <option value="ALL">All Vouchers</option>
              <option value="Sales">Sales Vouchers</option>
              <option value="Purchase">Purchase Vouchers</option>
              <option value="Credit Note">Credit Notes</option>
              <option value="Debit Note">Debit Notes</option>
              <option value="Receipt">Receipts</option>
              <option value="Payment">Payments</option>
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Customer</label>
            <Select value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} className="h-8">
              <option value="ALL">All Customers</option>
              {state.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Vendor</label>
            <Select value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} className="h-8">
              <option value="ALL">All Vendors</option>
              {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Tally Company</label>
            <Input
              value={mapping.tallyCompanyName}
              onChange={(e) => setMapping({ ...mapping, tallyCompanyName: e.target.value })}
              className="h-8"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2 text-xs text-emerald-900 no-print">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {selectedVoucherIds.size > 0
            ? `${selectedVoucherIds.size} vouchers selected for export (uncheck to export all ${voucherRows.length} filtered vouchers).`
            : `Showing ${voucherRows.length} balanced accounting vouchers. Use checkboxes to export specific records only.`}
        </span>
      </div>

      <Tabs defaultValue="vouchers">
        <TabsList className="no-print">
          <TabsTrigger value="vouchers">Accounting Vouchers ({voucherRows.length})</TabsTrigger>
          <TabsTrigger value="ledgers">Customer & Vendor Ledgers ({ledgerRows.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="vouchers">
          <DataTable
            data={voucherRows}
            columns={voucherCols}
            keyExtractor={(r) => r.id}
            pageSize={15}
            selectable
            selectedKeys={selectedVoucherIds}
            onSelectionChange={setSelectedVoucherIds}
          />
        </TabsContent>

        <TabsContent value="ledgers">
          <DataTable
            data={ledgerRows}
            keyExtractor={(l) => l.id}
            pageSize={15}
            selectable
            selectedKeys={selectedLedgerIds}
            onSelectionChange={setSelectedLedgerIds}
            columns={[
              { key: 'name', header: 'Ledger Name', render: (l) => <span className="font-medium text-slate-900">{l.name}</span> },
              { key: 'grp', header: 'Tally Group', render: (l) => <Badge variant={l.group.includes('Debtors') ? 'blue' : 'orange'}>{l.group}</Badge> },
              { key: 'gst', header: 'GSTIN', render: (l) => <span className="font-mono text-xs">{l.gstin}</span> },
              { key: 'st', header: 'State', render: (l) => l.state },
              { key: 'op', header: 'Opening Balance', align: 'right', render: (l) => formatINR(l.opening) },
            ]}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(previewData)} onOpenChange={(o) => !o && setPreviewKind(null)}>
        <DialogContent className="max-w-4xl">
          {previewData && (
            <>
              <DialogHeader>
                <DialogTitle>{previewData.title}</DialogTitle>
                <DialogDescription>{previewData.sub}</DialogDescription>
              </DialogHeader>
              <div className="flex justify-between gap-2 pb-2">
                <div className="flex gap-2">
                  <Button size="sm" variant={previewKind === 'vouchers' ? 'default' : 'outline'} onClick={() => setPreviewKind('vouchers')}>Vouchers XML</Button>
                  <Button size="sm" variant={previewKind === 'masters' ? 'default' : 'outline'} onClick={() => setPreviewKind('masters')}>Masters XML</Button>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(previewData.xml)
                    notify('Copied', 'Tally XML copied to clipboard.')
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy XML
                </Button>
              </div>
              <pre className="max-h-[55vh] overflow-auto rounded-lg border bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
                {previewData.xml.slice(0, 12000)}
                {previewData.xml.length > 12000 ? '\n\n... (truncated in preview; download XML for full output)' : ''}
              </pre>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
