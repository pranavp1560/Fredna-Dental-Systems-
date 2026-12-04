import { useMemo } from 'react'
import { Download } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getAgeingBucket, round2 } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'

export function OutstandingPayablesPage() {
  const { state, notify } = useERP()
  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])

  const openBills = useMemo(() => {
    return state.purchaseInvoices
      .filter((p) => round2(p.grandTotal - p.paidAmount) > 0.5)
      .map((bill) => {
        const out = round2(bill.grandTotal - bill.paidAmount)
        const age = getAgeingBucket(bill.billDate)
        return { bill, out, ...age, supplier: supplierMap.get(bill.supplierId) }
      })
      .sort((a, b) => b.ageDays - a.ageDays)
  }, [state.purchaseInvoices, supplierMap])

  const totalPayable = openBills.reduce((s, r) => s + r.out, 0)

  const columns: ColumnDef<(typeof openBills)[number]>[] = [
    { key: 'sup', header: 'Supplier', render: (r) => <span className="font-medium">{r.supplier?.name}</span> },
    { key: 'bill', header: 'Bill #', render: (r) => <span className="font-mono font-semibold">{r.bill.billNumber}</span> },
    { key: 'date', header: 'Bill Date', render: (r) => formatDate(r.bill.billDate) },
    { key: 'due', header: 'Due Date', render: (r) => formatDate(r.bill.dueDate) },
    { key: 'tot', header: 'Bill Amt', align: 'right', render: (r) => formatINR(r.bill.grandTotal) },
    { key: 'out', header: 'Payable', align: 'right', render: (r) => <span className="font-bold text-red-600">{formatINR(r.out)}</span> },
    { key: 'bucket', header: 'Ageing', render: (r) => <StatusBadge status={r.bucket} /> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Outstanding Payables"
        subtitle={`Total Supplier Payables Pending: ${formatINR(totalPayable)}`}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              exportToExcel(
                openBills.map((r) => ({
                  Supplier: r.supplier?.name,
                  Bill: r.bill.billNumber,
                  Date: r.bill.billDate,
                  Due: r.bill.dueDate,
                  Outstanding: r.out,
                  Ageing: r.bucket,
                })),
                'fredna-payables-ageing',
                'Payables'
              )
              notify('Exported', 'Payables Ageing exported.')
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export Excel
          </Button>
        }
      />

      <DataTable data={openBills} columns={columns} keyExtractor={(r) => r.bill.id} />
    </div>
  )
}
