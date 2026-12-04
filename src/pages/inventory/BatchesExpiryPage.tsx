import { useMemo, useState } from 'react'
import { AlertTriangle, Download, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getExpiryStatus } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import type { ExpiryStatus, ProductBatch } from '@/types/erp'

export function BatchesExpiryPage() {
  const { state, createStockAdjustment, notify } = useERP()
  const [search, setSearch] = useState('')
  const [expiryFilter, setExpiryFilter] = useState<string>('ALL')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])
  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s.name])), [state.suppliers])
  const whMap = useMemo(() => new Map(state.warehouses.map((w) => [w.id, w.name])), [state.warehouses])

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.batches
      .map((b) => ({
        batch: b,
        product: productMap.get(b.productId),
        exp: getExpiryStatus(b.expiryDate),
      }))
      .filter(({ batch, product, exp }) => {
        if (expiryFilter !== 'ALL' && exp.status !== expiryFilter) return false
        if (!q) return true
        return (
          batch.batchNumber.toLowerCase().includes(q) ||
          (product?.name.toLowerCase().includes(q) ?? false) ||
          (product?.sku.toLowerCase().includes(q) ?? false)
        )
      })
      .sort((a, b) => a.batch.expiryDate.localeCompare(b.batch.expiryDate))
  }, [state.batches, productMap, search, expiryFilter])

  const counts = useMemo(() => {
    const c: Record<ExpiryStatus, number> = {
      Expired: 0,
      'Expiring in 30 Days': 0,
      'Expiring in 60 Days': 0,
      'Expiring in 90 Days': 0,
      'Good Stock': 0,
      'No Expiry': 0,
    }
    state.batches.forEach((b) => {
      if (b.qtyAvailable > 0) c[getExpiryStatus(b.expiryDate).status]++
    })
    return c
  }, [state.batches])

  const columns: ColumnDef<{
    batch: ProductBatch
    product: ReturnType<typeof productMap.get>
    exp: ReturnType<typeof getExpiryStatus>
  }>[] = [
    {
      key: 'batchNo',
      header: 'Batch #',
      sortValue: (r) => r.batch.batchNumber,
      render: (r) => <span className="font-mono font-semibold text-navy-900">{r.batch.batchNumber}</span>,
    },
    {
      key: 'product',
      header: 'Product',
      sortValue: (r) => r.product?.name || '',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.product?.name || r.batch.productId}</div>
          <div className="text-[11px] text-slate-500">{supplierMap.get(r.batch.supplierId)}</div>
        </div>
      ),
    },
    { key: 'mfg', header: 'Mfg Date', render: (r) => formatDate(r.batch.mfgDate) },
    {
      key: 'exp',
      header: 'Expiry Date',
      sortValue: (r) => r.batch.expiryDate,
      render: (r) => (
        <div>
          <div className="font-medium">{formatDate(r.batch.expiryDate)}</div>
          <div className="text-[10px] text-slate-500">
            {r.exp.daysRemaining < 0 ? `${Math.abs(r.exp.daysRemaining)}d ago` : `${r.exp.daysRemaining}d left`}
          </div>
        </div>
      ),
    },
    { key: 'rec', header: 'Recd', align: 'right', render: (r) => r.batch.qtyReceived },
    {
      key: 'avail',
      header: 'Available',
      align: 'right',
      sortValue: (r) => r.batch.qtyAvailable,
      render: (r) => <span className="font-bold">{r.batch.qtyAvailable}</span>,
    },
    { key: 'cost', header: 'Cost', align: 'right', render: (r) => formatINR(r.batch.purchaseCost) },
    { key: 'wh', header: 'Warehouse', render: (r) => whMap.get(r.batch.warehouseId) || r.batch.warehouseId },
    { key: 'status', header: 'Expiry Status', render: (r) => <StatusBadge status={r.exp.status} /> },
    {
      key: 'action',
      header: 'FEFO / Action',
      align: 'right',
      render: (r) =>
        r.exp.status === 'Expired' && r.batch.qtyAvailable > 0 ? (
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              createStockAdjustment({
                date: new Date().toISOString().slice(0, 10),
                productId: r.batch.productId,
                batchId: r.batch.id,
                batchNumber: r.batch.batchNumber,
                warehouseId: r.batch.warehouseId,
                adjustmentType: 'Damage / Expiry Write-Off',
                quantity: r.batch.qtyAvailable,
                reason: `Expired batch ${r.batch.batchNumber} write-off`,
              })
            }}
          >
            Write-Off
          </Button>
        ) : (
          <span className="text-[11px] text-slate-400">FEFO Eligible</span>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Batch & Expiry Management (FEFO)"
        subtitle="First-Expiry-First-Out dispatch enforcement — expired batches are automatically locked from dispatch"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              exportToExcel(
                enriched.map((r) => ({
                  Batch: r.batch.batchNumber,
                  Product: r.product?.name,
                  Supplier: supplierMap.get(r.batch.supplierId),
                  'Purchase Date': r.batch.purchaseDate,
                  'Mfg Date': r.batch.mfgDate,
                  'Expiry Date': r.batch.expiryDate,
                  Received: r.batch.qtyReceived,
                  Available: r.batch.qtyAvailable,
                  Cost: r.batch.purchaseCost,
                  Warehouse: whMap.get(r.batch.warehouseId),
                  Status: r.exp.status,
                })),
                'fredna-batch-expiry-report',
                'Batches'
              )
              notify('Exported', 'Batch & Expiry Excel report downloaded.')
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export Expiry Report
          </Button>
        }
      />

      {/* Alert Summary Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {(
          [
            ['Expired', counts['Expired'], 'border-red-200 bg-red-50 text-red-700'],
            ['Expiring in 30 Days', counts['Expiring in 30 Days'], 'border-amber-200 bg-amber-50 text-amber-800'],
            ['Expiring in 60 Days', counts['Expiring in 60 Days'], 'border-amber-200 bg-amber-50/60 text-amber-700'],
            ['Expiring in 90 Days', counts['Expiring in 90 Days'], 'border-blue-200 bg-blue-50 text-blue-700'],
            ['Good Stock', counts['Good Stock'], 'border-emerald-200 bg-emerald-50 text-emerald-700'],
          ] as const
        ).map(([label, count, cls]) => (
          <button
            key={label}
            type="button"
            onClick={() => setExpiryFilter(expiryFilter === label ? 'ALL' : label)}
            className={`rounded-lg border p-3 text-left transition-all ${cls} ${expiryFilter === label ? 'ring-2 ring-navy-700' : ''}`}
          >
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span>{label}</span>
              {label === 'Expired' && <AlertTriangle className="h-3.5 w-3.5" />}
            </div>
            <div className="mt-1 text-lg font-bold">{count} Batches</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search batch #, product or SKU..." className="pl-8" />
        </div>
        <Select value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value)} className="w-52">
          <option value="ALL">All Expiry Buckets</option>
          <option value="Expired">Expired (Blocked)</option>
          <option value="Expiring in 30 Days">Expiring in 30 Days</option>
          <option value="Expiring in 60 Days">Expiring in 60 Days</option>
          <option value="Expiring in 90 Days">Expiring in 90 Days</option>
          <option value="Good Stock">Good Stock</option>
        </Select>
      </div>

      <DataTable data={enriched} columns={columns} keyExtractor={(r) => r.batch.id} pageSize={15} />
    </div>
  )
}
