import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, IndianRupee, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getAgeingBucket, getInvoiceOutstanding, type AgeingBucket } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import type { SalesInvoice } from '@/types/erp'

export function OutstandingReceivablesPage() {
  const { state, notify } = useERP()
  const navigate = useNavigate()
  const [bucketFilter, setBucketFilter] = useState<string>('ALL')
  const [search, setSearch] = useState('')

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const openInvoices = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.salesInvoices
      .filter((i) => i.status !== 'Cancelled' && getInvoiceOutstanding(i) > 0)
      .map((inv) => {
        const out = getInvoiceOutstanding(inv)
        const age = getAgeingBucket(inv.invoiceDate)
        return { inv, out, ...age, customer: customerMap.get(inv.customerId) }
      })
      .filter((r) => {
        if (bucketFilter !== 'ALL' && r.bucket !== bucketFilter) return false
        if (!q) return true
        return (
          r.inv.invoiceNumber.toLowerCase().includes(q) ||
          (r.customer?.name.toLowerCase().includes(q) ?? false)
        )
      })
      .sort((a, b) => b.ageDays - a.ageDays)
  }, [state.salesInvoices, customerMap, bucketFilter, search])

  const bucketTotals = useMemo(() => {
    const sums: Record<AgeingBucket, number> = {
      '0-30 Days': 0,
      '31-60 Days': 0,
      '61-90 Days': 0,
      '90+ Days': 0,
    }
    state.salesInvoices
      .filter((i) => i.status !== 'Cancelled' && getInvoiceOutstanding(i) > 0)
      .forEach((inv) => {
        const { bucket } = getAgeingBucket(inv.invoiceDate)
        sums[bucket] += getInvoiceOutstanding(inv)
      })
    return sums
  }, [state.salesInvoices])

  type Row = (typeof openInvoices)[number]

  const columns: ColumnDef<Row>[] = [
    { key: 'cust', header: 'Customer', sortValue: (r) => r.customer?.name || '', render: (r) => <span className="font-medium text-slate-900">{r.customer?.name}</span> },
    { key: 'inv', header: 'Invoice #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.inv.invoiceNumber}</span> },
    { key: 'idate', header: 'Inv Date', render: (r) => formatDate(r.inv.invoiceDate) },
    { key: 'ddate', header: 'Due Date', render: (r) => formatDate(r.inv.dueDate) },
    { key: 'amt', header: 'Invoice Amt', align: 'right', render: (r) => formatINR(r.inv.grandTotal) },
    { key: 'paid', header: 'Paid Amt', align: 'right', render: (r) => formatINR(r.inv.paidAmount) },
    { key: 'out', header: 'Outstanding', align: 'right', sortValue: (r) => r.out, render: (r) => <span className="font-bold text-red-600">{formatINR(r.out)}</span> },
    {
      key: 'age',
      header: 'Ageing Bucket',
      sortValue: (r) => r.ageDays,
      render: (r) => {
        const variant =
          r.bucket === '90+ Days'
            ? 'red'
            : r.bucket === '61-90 Days' || r.bucket === '31-60 Days'
              ? 'orange'
              : 'blue'
        return (
          <div className="flex items-center gap-1.5">
            <Badge variant={variant}>{r.bucket}</Badge>
            <span className="text-[10px] text-slate-500">({r.ageDays}d)</span>
          </div>
        )
      },
    },
    {
      key: 'act',
      header: 'Collect',
      align: 'right',
      render: (r) => (
        <Button size="sm" variant="success" onClick={() => navigate(`/accounts/receipts?customer=${r.inv.customerId}`)}>
          <IndianRupee className="h-3.5 w-3.5" /> Receive
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Outstanding Receivables & Ageing Analysis"
        subtitle="Bill-by-bill customer receivables across 0–30, 31–60, 61–90, and 90+ days ageing buckets"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(
                  openInvoices.map((r) => ({
                    Customer: r.customer?.name,
                    Invoice: r.inv.invoiceNumber,
                    'Invoice Date': r.inv.invoiceDate,
                    'Due Date': r.inv.dueDate,
                    'Invoice Amount': r.inv.grandTotal,
                    'Paid Amount': r.inv.paidAmount,
                    Outstanding: r.out,
                    'Age (Days)': r.ageDays,
                    'Ageing Bucket': r.bucket,
                  })),
                  'fredna-receivables-ageing',
                  'ReceivablesAgeing'
                )
                notify('Exported', 'Receivables Ageing exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print Ageing
            </Button>
          </>
        }
      />

      {/* Ageing Buckets */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 no-print">
        {(
          [
            ['0-30 Days', 'border-blue-200 bg-blue-50 text-blue-900'],
            ['31-60 Days', 'border-amber-200 bg-amber-50 text-amber-900'],
            ['61-90 Days', 'border-orange-200 bg-orange-50 text-orange-900'],
            ['90+ Days', 'border-red-200 bg-red-50 text-red-900'],
          ] as Array<[AgeingBucket, string]>
        ).map(([b, cls]) => (
          <button
            key={b}
            type="button"
            onClick={() => setBucketFilter(bucketFilter === b ? 'ALL' : b)}
            className={`rounded-lg border p-3.5 text-left transition-all ${cls} ${bucketFilter === b ? 'ring-2 ring-navy-900' : ''}`}
          >
            <div className="text-xs font-medium">{b}</div>
            <div className="mt-1 text-lg font-bold tabular-nums">{formatINR(bucketTotals[b])}</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border bg-white p-3 no-print">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer or invoice #..."
          className="max-w-xs"
        />
        <Select value={bucketFilter} onChange={(e) => setBucketFilter(e.target.value)} className="w-48">
          <option value="ALL">All Ageing Buckets</option>
          <option value="0-30 Days">0–30 Days</option>
          <option value="31-60 Days">31–60 Days</option>
          <option value="61-90 Days">61–90 Days</option>
          <option value="90+ Days">90+ Days</option>
        </Select>
      </div>

      <DataTable data={openInvoices} columns={columns} keyExtractor={(r) => r.inv.id} />
    </div>
  )
}
