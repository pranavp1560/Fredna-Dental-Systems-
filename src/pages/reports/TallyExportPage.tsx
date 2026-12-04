import { useMemo, useState } from 'react'
import { Download, FileCode2, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR } from '@/lib/formatters'
import { downloadTallyXML, exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface DayBookRow {
  id: string
  date: string
  voucherNo: string
  voucherType: string
  ledger: string
  debit: number
  credit: number
}

export function TallyExportPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c.name])), [state.customers])
  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s.name])), [state.suppliers])

  const dayBook = useMemo(() => {
    const rows: DayBookRow[] = []
    const inRange = (d: string) => d >= fromDate && d <= toDate

    state.salesInvoices
      .filter((i) => i.status !== 'Cancelled' && inRange(i.invoiceDate))
      .forEach((i) =>
        rows.push({
          id: `DB-SI-${i.id}`,
          date: i.invoiceDate,
          voucherNo: i.invoiceNumber,
          voucherType: 'Sales',
          ledger: customerMap.get(i.customerId) || 'Sundry Debtor',
          debit: i.grandTotal,
          credit: 0,
        })
      )
    state.receipts
      .filter((r) => inRange(r.date))
      .forEach((r) =>
        rows.push({
          id: `DB-RC-${r.id}`,
          date: r.date,
          voucherNo: r.receiptNumber,
          voucherType: 'Receipt',
          ledger: customerMap.get(r.customerId) || 'Customer Receipt',
          debit: 0,
          credit: r.amountReceived,
        })
      )
    state.purchaseInvoices
      .filter((p) => inRange(p.billDate))
      .forEach((p) =>
        rows.push({
          id: `DB-PI-${p.id}`,
          date: p.billDate,
          voucherNo: p.billNumber,
          voucherType: 'Purchase',
          ledger: supplierMap.get(p.supplierId) || 'Sundry Creditor',
          debit: 0,
          credit: p.grandTotal,
        })
      )
    state.supplierPayments
      .filter((sp) => inRange(sp.date))
      .forEach((sp) =>
        rows.push({
          id: `DB-SP-${sp.id}`,
          date: sp.date,
          voucherNo: sp.voucherNumber,
          voucherType: 'Payment',
          ledger: supplierMap.get(sp.supplierId) || 'Supplier Payment',
          debit: sp.amountPaid,
          credit: 0,
        })
      )
    state.creditNotes
      .filter((cn) => inRange(cn.date))
      .forEach((cn) =>
        rows.push({
          id: `DB-CN-${cn.id}`,
          date: cn.date,
          voucherNo: cn.creditNoteNumber,
          voucherType: 'Credit Note',
          ledger: customerMap.get(cn.customerId) || 'Customer',
          debit: 0,
          credit: cn.totalAmount,
        })
      )

    return rows.sort((a, b) => b.date.localeCompare(a.date))
  }, [state, customerMap, supplierMap, fromDate, toDate])

  const salesRegister = useMemo(
    () => state.salesInvoices.filter((i) => i.status !== 'Cancelled' && i.invoiceDate >= fromDate && i.invoiceDate <= toDate),
    [state.salesInvoices, fromDate, toDate]
  )

  const purchaseRegister = useMemo(
    () => state.purchaseInvoices.filter((p) => p.billDate >= fromDate && p.billDate <= toDate),
    [state.purchaseInvoices, fromDate, toDate]
  )

  const dayBookCols: ColumnDef<DayBookRow>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    { key: 'vno', header: 'Voucher #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.voucherNo}</span> },
    { key: 'vtype', header: 'Voucher Type', render: (r) => r.voucherType },
    { key: 'ledger', header: 'Party / Ledger', render: (r) => r.ledger },
    { key: 'dr', header: 'Debit (₹)', align: 'right', render: (r) => (r.debit > 0 ? formatINR(r.debit) : '-') },
    { key: 'cr', header: 'Credit (₹)', align: 'right', render: (r) => (r.credit > 0 ? formatINR(r.credit) : '-') },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tally-Style Registers & XML Export"
        subtitle="Day Book, Sales Register, Purchase Register & Simulated Tally Prime XML Export"
        actions={
          <>
            <Button
              variant="accent"
              size="sm"
              onClick={() => {
                downloadTallyXML(salesRegister, state.customers, state.companySettings.companyName)
                notify(
                  'Tally XML Exported (Demo)',
                  `Generated Tally-compatible XML for ${Math.min(50, salesRegister.length)} vouchers.`
                )
              }}
            >
              <FileCode2 className="h-3.5 w-3.5" /> Export Tally XML (Simulated)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(dayBook, 'fredna-tally-daybook', 'DayBook')
                notify('Excel Exported', 'Day Book downloaded as Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Day Book Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs no-print">
        <span>
          <strong>Tally Integration Preview:</strong> Exports voucher XML formatted for TallyPrime / Tally.ERP 9 import using demo transaction data.
        </span>
        <div className="flex items-center gap-2">
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-36 bg-white" />
          <span>to</span>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-36 bg-white" />
        </div>
      </div>

      <Tabs defaultValue="daybook">
        <TabsList className="no-print">
          <TabsTrigger value="daybook">Day Book ({dayBook.length})</TabsTrigger>
          <TabsTrigger value="sales">Sales Register ({salesRegister.length})</TabsTrigger>
          <TabsTrigger value="purchase">Purchase Register ({purchaseRegister.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="daybook">
          <DataTable data={dayBook} columns={dayBookCols} keyExtractor={(r) => r.id} pageSize={15} />
        </TabsContent>

        <TabsContent value="sales">
          <DataTable
            data={salesRegister}
            keyExtractor={(i) => i.id}
            pageSize={15}
            columns={[
              { key: 'inv', header: 'Invoice #', render: (i) => <span className="font-mono font-semibold">{i.invoiceNumber}</span> },
              { key: 'date', header: 'Date', render: (i) => formatDate(i.invoiceDate) },
              { key: 'cust', header: 'Customer', render: (i) => customerMap.get(i.customerId) || '-' },
              { key: 'taxable', header: 'Taxable Value', align: 'right', render: (i) => formatINR(i.taxableAmount) },
              { key: 'gst', header: 'GST', align: 'right', render: (i) => formatINR(i.cgstTotal + i.sgstTotal + i.igstTotal) },
              { key: 'tot', header: 'Total', align: 'right', render: (i) => <span className="font-semibold">{formatINR(i.grandTotal)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="purchase">
          <DataTable
            data={purchaseRegister}
            keyExtractor={(p) => p.id}
            pageSize={15}
            columns={[
              { key: 'sup', header: 'Supplier', render: (p) => supplierMap.get(p.supplierId) || '-' },
              { key: 'inv', header: 'Invoice #', render: (p) => <span className="font-mono font-semibold">{p.billNumber}</span> },
              { key: 'date', header: 'Date', render: (p) => formatDate(p.billDate) },
              { key: 'val', header: 'Purchase Value', align: 'right', render: (p) => formatINR(p.taxableAmount) },
              { key: 'gst', header: 'GST', align: 'right', render: (p) => formatINR(p.cgstTotal + p.sgstTotal + p.igstTotal) },
              { key: 'tot', header: 'Total', align: 'right', render: (p) => <span className="font-semibold">{formatINR(p.grandTotal)}</span> },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
