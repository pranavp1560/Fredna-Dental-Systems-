import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getProductStockMetrics } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import type { Product } from '@/types/erp'

export function StockOverviewPage() {
  const { state, notify } = useERP()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [whFilter, setWhFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const whMap = useMemo(() => new Map(state.warehouses.map((w) => [w.id, w.name])), [state.warehouses])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.products
      .map((p) => ({ product: p, metrics: getProductStockMetrics(p, state.batches) }))
      .filter(({ product: p, metrics }) => {
        if (whFilter !== 'ALL' && p.defaultWarehouseId !== whFilter) return false
        if (statusFilter !== 'ALL' && metrics.stockStatus !== statusFilter) return false
        if (!q) return true
        return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
      })
  }, [state.products, state.batches, search, whFilter, statusFilter])

  const totalValue = rows.reduce((s, r) => s + r.metrics.stockValue, 0)

  const columns: ColumnDef<{ product: Product; metrics: ReturnType<typeof getProductStockMetrics> }>[] = [
    {
      key: 'product',
      header: 'Product & SKU',
      sortValue: (r) => r.product.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.product.name}</div>
          <div className="text-[11px] font-mono text-slate-500">{r.product.sku}</div>
        </div>
      ),
    },
    { key: 'cat', header: 'Category', sortValue: (r) => r.product.category, render: (r) => r.product.category },
    {
      key: 'avail',
      header: 'Available Qty',
      align: 'right',
      sortValue: (r) => r.metrics.availableQty,
      render: (r) => <span className="font-semibold">{r.metrics.availableQty} {r.product.uom}</span>,
    },
    {
      key: 'res',
      header: 'Reserved',
      align: 'right',
      sortValue: (r) => r.product.reservedStock,
      render: (r) => r.product.reservedStock,
    },
    {
      key: 'batches',
      header: 'Batches',
      align: 'center',
      sortValue: (r) => r.metrics.batchCount,
      render: (r) => r.metrics.batchCount,
    },
    {
      key: 'wh',
      header: 'Warehouse',
      render: (r) => whMap.get(r.product.defaultWarehouseId) || r.product.defaultWarehouseId,
    },
    {
      key: 'val',
      header: 'Stock Value',
      align: 'right',
      sortValue: (r) => r.metrics.stockValue,
      render: (r) => <span className="font-medium">{formatINR(r.metrics.stockValue)}</span>,
    },
    {
      key: 'reorder',
      header: 'Reorder Level',
      align: 'right',
      sortValue: (r) => r.product.minStockLevel,
      render: (r) => `${r.product.minStockLevel} ${r.product.uom}`,
    },
    {
      key: 'status',
      header: 'Stock Status',
      render: (r) => <StatusBadge status={r.metrics.stockStatus} />,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stock Overview"
        subtitle={`Total Inventory Valuation: ${formatINR(totalValue)} across ${rows.length} SKUs`}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              exportToExcel(
                rows.map((r) => ({
                  SKU: r.product.sku,
                  Product: r.product.name,
                  Category: r.product.category,
                  Available: r.metrics.availableQty,
                  Reserved: r.product.reservedStock,
                  Batches: r.metrics.batchCount,
                  Warehouse: whMap.get(r.product.defaultWarehouseId),
                  'Stock Value': r.metrics.stockValue,
                  'Reorder Level': r.product.minStockLevel,
                  Status: r.metrics.stockStatus,
                })),
                'fredna-stock-overview',
                'Stock'
              )
              notify('Excel Exported', 'Stock Overview exported.')
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export Excel
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product or SKU..." className="pl-8" />
        </div>
        <Select value={whFilter} onChange={(e) => setWhFilter(e.target.value)} className="w-52">
          <option value="ALL">All Warehouses</option>
          {state.warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="ALL">All Statuses</option>
          <option value="Optimal">Optimal</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Critical Low">Critical Low</option>
          <option value="Out of Stock">Out of Stock</option>
        </Select>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        keyExtractor={(r) => r.product.id}
        onRowClick={(r) => navigate(`/inventory/products/${r.product.id}`)}
      />
    </div>
  )
}
