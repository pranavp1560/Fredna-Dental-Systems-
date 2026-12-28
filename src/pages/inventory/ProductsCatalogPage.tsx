import React, { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, Edit3, Plus, Search, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { Product } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'

export function ProductsCatalogPage() {
  const navigate = useNavigate()
  const { state, can, recordDownload, notify } = useERP()
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('q') || '')
  const [groupFilter, setGroupFilter] = useState('ALL')
  const [subgroupFilter, setSubgroupFilter] = useState('ALL')
  const [stockTab, setStockTab] = useState<'ALL' | 'LOW'>(
    searchParams.get('tab') === 'low' ? 'LOW' : 'ALL'
  )

  const subgroupsForGroup = useMemo(() => {
    const gid = groupFilter === 'ALL' ? '' : groupFilter
    return state.productSubgroups.filter((s) => !gid || s.productGroupId === gid)
  }, [state.productSubgroups, groupFilter])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.products.filter((p) => {
      if (stockTab === 'LOW' && p.currentStock > p.minStockLevel) return false
      if (groupFilter !== 'ALL' && p.productGroupId !== groupFilter && p.category !== groupFilter) return false
      if (subgroupFilter !== 'ALL' && p.productSubgroupId !== subgroupFilter && p.productSubgroup !== subgroupFilter) {
        return false
      }
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.productSubgroup?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [state.products, stockTab, groupFilter, subgroupFilter, search])

  const handleExport = () => {
    const rows = filtered.map((p) => ({
      SKU: p.sku,
      'Product Name': p.name,
      'Product Group': p.category,
      'Product Subgroup': p.productSubgroup || '-',
      UOM: p.uom,
      'Purchase Price': p.purchasePrice,
      'Selling Price': p.sellingPrice,
      'Available Stock': p.currentStock,
      Status: p.status,
    }))
    const fname = `fds-products-${toISODate()}`
    exportToExcel(rows, fname, 'Products')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Products',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'Products' }),
    })
    notify('Products Exported', `${rows.length} products exported to Excel.`)
  }

  const columns: ColumnDef<Product>[] = [
    { key: 'sku', header: 'SKU', sortValue: (p) => p.sku, render: (p) => <span className="font-mono font-semibold text-navy-900">{p.sku}</span> },
    {
      key: 'name',
      header: 'Product Name',
      sortValue: (p) => p.name,
      render: (p) => (
        <div>
          <div className="font-medium text-slate-900">{p.name}</div>
          <div className="text-[11px] text-slate-500">HSN {p.hsnCode} • GST {p.gstRate}%</div>
        </div>
      ),
    },
    { key: 'grp', header: 'Product Group', render: (p) => <Badge variant="blue">{p.category}</Badge> },
    { key: 'sub', header: 'Product Subgroup', render: (p) => <span className="text-slate-600">{p.productSubgroup || '-'}</span> },
    { key: 'uom', header: 'UOM', align: 'center', render: (p) => p.uom },
    { key: 'pur', header: 'Purchase Price', align: 'right', sortValue: (p) => p.purchasePrice, render: (p) => formatINR(p.purchasePrice) },
    { key: 'sell', header: 'Selling Price', align: 'right', sortValue: (p) => p.sellingPrice, render: (p) => <span className="font-semibold">{formatINR(p.sellingPrice)}</span> },
    {
      key: 'stk',
      header: 'Available Stock',
      align: 'right',
      sortValue: (p) => p.currentStock,
      render: (p) => (
        <span className={p.currentStock <= p.minStockLevel ? 'font-bold text-red-600' : 'font-bold text-slate-900'}>
          {p.currentStock} {p.uom}
        </span>
      ),
    },
    {
      key: 'st',
      header: 'Status',
      render: (p) => (
        <StatusBadge status={p.currentStock <= 0 ? 'Out of Stock' : p.currentStock <= p.minStockLevel ? 'Low Stock' : 'Optimal'} />
      ),
    },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (p) =>
        can('products', 'edit') ? (
          <Button size="sm" variant="ghost" onClick={() => navigate(`/products/${p.id}/edit`)}>
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products & Inventory Catalog"
        subtitle={`${state.products.length} FDS products • Total available stock: ${state.products.reduce((s, p) => s + p.currentStock, 0).toLocaleString('en-IN')} units`}
        actions={
          <>
            {can('products', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/products/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('products', 'export') && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> Export Excel
              </Button>
            )}
            {can('products', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/products/new')}>
                <Plus className="h-3.5 w-3.5" /> Add Product
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-12">
        <div className="relative sm:col-span-4">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU, group or subgroup..."
            className="pl-8"
          />
        </div>
        <div className="sm:col-span-3">
          <Select
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value)
              setSubgroupFilter('ALL')
            }}
          >
            <option value="ALL">All Product Groups</option>
            {state.productGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select value={subgroupFilter} onChange={(e) => setSubgroupFilter(e.target.value)}>
            <option value="ALL">All Subgroups</option>
            {subgroupsForGroup.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Select value={stockTab} onChange={(e) => setStockTab(e.target.value as 'ALL' | 'LOW')}>
            <option value="ALL">All Stock</option>
            <option value="LOW">Low Stock Only</option>
          </Select>
        </div>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(p) => p.id} />
    </div>
  )
}
