import { useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import type { StockLedgerEntry, StockTransactionType } from '@/types/erp'

const TYPES: StockTransactionType[] = [
  'Opening Stock',
  'Purchase Receipt',
  'Sales Dispatch',
  'Sales Return',
  'Purchase Return',
  'Stock Adjustment',
  'Stock Transfer',
  'Damage / Expiry Write-Off',
]

export function StockLedgerPage() {
  const { state, notify } = useERP()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])
  const whMap = useMemo(() => new Map(state.warehouses.map((w) => [w.id, w.name])), [state.warehouses])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.stockLedger.filter((entry) => {
      if (typeFilter !== 'ALL' && entry.type !== typeFilter) return false
      if (!q) return true
      const p = productMap.get(entry.productId)
      return (
        entry.referenceNumber.toLowerCase().includes(q) ||
        (entry.batchNumber?.toLowerCase().includes(q) ?? false) ||
        (p?.name.toLowerCase().includes(q) ?? false) ||
        (p?.sku.toLowerCase().includes(q) ?? false)
      )
    })
  }, [state.stockLedger, productMap, search, typeFilter])

  const columns: ColumnDef<StockLedgerEntry>[] = [
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      key: 'ref',
      header: 'Ref #',
      sortValue: (r) => r.referenceNumber,
      render: (r) => <span className="font-mono font-semibold text-navy-900">{r.referenceNumber}</span>,
    },
    { key: 'type', header: 'Transaction Type', render: (r) => <StatusBadge status={r.type} /> },
    {
      key: 'prod',
      header: 'Product & Batch',
      render: (r) => {
        const p = productMap.get(r.productId)
        return (
          <div>
            <div className="font-medium text-slate-900">{p?.name || r.productId}</div>
            <div className="text-[11px] text-slate-500">
              {p?.sku} {r.batchNumber ? `• Batch ${r.batchNumber}` : ''}
            </div>
          </div>
        )
      },
    },
    { key: 'wh', header: 'Warehouse', render: (r) => whMap.get(r.warehouseId) || r.warehouseId },
    {
      key: 'in',
      header: 'Qty In',
      align: 'right',
      render: (r) => (r.qtyIn > 0 ? <span className="font-semibold text-emerald-700">+{r.qtyIn}</span> : '-'),
    },
    {
      key: 'out',
      header: 'Qty Out',
      align: 'right',
      render: (r) => (r.qtyOut > 0 ? <span className="font-semibold text-red-600">-{r.qtyOut}</span> : '-'),
    },
    {
      key: 'bal',
      header: 'Running Bal',
      align: 'right',
      render: (r) => <span className="font-bold text-slate-900">{r.runningBalance}</span>,
    },
    { key: 'cost', header: 'Unit Cost', align: 'right', render: (r) => formatINR(r.unitCost) },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stock Ledger"
        subtitle="Audit trail of every opening balance, GRN receipt, sales dispatch, return, adjustment & write-off"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              exportToExcel(
                filtered.map((r) => ({
                  Date: r.date,
                  Reference: r.referenceNumber,
                  Type: r.type,
                  Product: productMap.get(r.productId)?.name,
                  Batch: r.batchNumber || '',
                  Warehouse: whMap.get(r.warehouseId),
                  'Qty In': r.qtyIn,
                  'Qty Out': r.qtyOut,
                  'Running Balance': r.runningBalance,
                  'Unit Cost': r.unitCost,
                  Remarks: r.remarks || '',
                })),
                'fredna-stock-ledger',
                'StockLedger'
              )
              notify('Exported', 'Stock Ledger exported to Excel.')
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export Excel
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, batch, or product..." className="pl-8" />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-56">
          <option value="ALL">All Transaction Types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </Select>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(r) => r.id} pageSize={15} />
    </div>
  )
}
