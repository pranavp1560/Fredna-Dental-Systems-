import { useMemo } from 'react'
import { Download } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import type { CreditNote } from '@/types/erp'

export function CreditNotesPage() {
  const { state, notify } = useERP()
  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c.name])), [state.customers])

  const columns: ColumnDef<CreditNote>[] = [
    { key: 'cn', header: 'Credit Note #', render: (c) => <span className="font-mono font-semibold text-navy-900">{c.creditNoteNumber}</span> },
    { key: 'date', header: 'Date', render: (c) => formatDate(c.date) },
    { key: 'cust', header: 'Customer', render: (c) => customerMap.get(c.customerId) || '-' },
    { key: 'inv', header: 'Original Invoice', render: (c) => <span className="font-mono">{c.invoiceNumber}</span> },
    { key: 'reason', header: 'Reason', render: (c) => c.reason },
    { key: 'taxable', header: 'Taxable', align: 'right', render: (c) => formatINR(c.taxableAmount) },
    { key: 'total', header: 'Credit Value', align: 'right', render: (c) => <span className="font-semibold">{formatINR(c.totalAmount)}</span> },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Credit Notes"
        subtitle="Customer credit notes linked to sales returns and customer ledger adjustments"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              exportToExcel(
                state.creditNotes.map((c) => ({
                  'Credit Note': c.creditNoteNumber,
                  Date: c.date,
                  Customer: customerMap.get(c.customerId),
                  'Invoice Ref': c.invoiceNumber,
                  Reason: c.reason,
                  Total: c.totalAmount,
                  Status: c.status,
                })),
                'fredna-credit-notes',
                'CreditNotes'
              )
              notify('Exported', 'Credit notes downloaded.')
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export Excel
          </Button>
        }
      />

      <DataTable data={state.creditNotes} columns={columns} keyExtractor={(c) => c.id} />
    </div>
  )
}
