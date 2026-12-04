import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { round2 } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function PurchaseReportsPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')

  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s.name])), [state.suppliers])

  const bills = useMemo(
    () => state.purchaseInvoices.filter((p) => p.billDate >= fromDate && p.billDate <= toDate),
    [state.purchaseInvoices, fromDate, toDate]
  )

  const bySupplier = useMemo(() => {
    const map = new Map<string, { id: string; name: string; bills: number; taxable: number; gst: number; total: number }>()
    bills.forEach((b) => {
      const prev = map.get(b.supplierId) || {
        id: b.supplierId,
        name: supplierMap.get(b.supplierId) || b.supplierId,
        bills: 0,
        taxable: 0,
        gst: 0,
        total: 0,
      }
      prev.bills += 1
      prev.taxable = round2(prev.taxable + b.taxableAmount)
      prev.gst = round2(prev.gst + b.cgstTotal + b.sgstTotal + b.igstTotal)
      prev.total = round2(prev.total + b.grandTotal)
      map.set(b.supplierId, prev)
    })
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [bills, supplierMap])

  const totalPurchase = round2(bills.reduce((s, b) => s + b.grandTotal, 0))
  const totalITC = round2(bills.reduce((s, b) => s + b.cgstTotal + b.sgstTotal + b.igstTotal, 0))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchase Reports"
        subtitle="Procurement summary by supplier and purchase invoice register"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(bySupplier, 'fredna-purchase-by-supplier', 'PurchaseBySupplier')
                notify('Exported', 'Purchase report exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Purchase Bills</div><div className="mt-1 text-lg font-bold">{bills.length}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Total Purchase Value</div><div className="mt-1 text-lg font-bold text-navy-900">{formatINR(totalPurchase)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Eligible Input GST (ITC)</div><div className="mt-1 text-lg font-bold text-emerald-700">{formatINR(totalITC)}</div></CardContent></Card>
      </div>

      <div className="flex items-center gap-2 rounded-lg border bg-white p-3 text-xs no-print">
        <span>Date Range:</span>
        <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-36" />
        <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-36" />
      </div>

      <DataTable
        data={bySupplier}
        keyExtractor={(r) => r.id}
        columns={[
          { key: 'sup', header: 'Supplier', sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
          { key: 'cnt', header: 'Bills', align: 'right', render: (r) => r.bills },
          { key: 'tax', header: 'Taxable', align: 'right', render: (r) => formatINR(r.taxable) },
          { key: 'gst', header: 'GST (ITC)', align: 'right', render: (r) => formatINR(r.gst) },
          { key: 'tot', header: 'Total Purchase', align: 'right', sortValue: (r) => r.total, render: (r) => <span className="font-semibold">{formatINR(r.total)}</span> },
        ]}
      />
    </div>
  )
}
