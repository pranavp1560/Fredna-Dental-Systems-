import React, { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Edit3, Eye, Plus, Search, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getProductStockMetrics } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { exportToExcel, parseExcelFile } from '@/lib/export-utils'
import type { GSTRate, Product, ProductCategory, UnitOfMeasurement } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const CATEGORIES: ProductCategory[] = [
  'Dental Crowns',
  'Dental Caps',
  'Teeth Aligners',
  'Zirconia Products',
  'Ceramic Products',
  'Dental Implants',
  'Dental Consumables',
  'Dental Accessories',
]

const UOMS: UnitOfMeasurement[] = ['PCS', 'BOX', 'SET', 'KIT', 'PACK', 'ML', 'GM', 'TUBE']

export function ProductsPage() {
  const { state, addProduct, updateProduct, importProducts, notify } = useERP()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState<string>('ALL')
  const [stockFilter, setStockFilter] = useState<string>('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)

  const [form, setForm] = useState<Omit<Product, 'id'>>({
    sku: '',
    name: '',
    category: 'Dental Crowns',
    brand: 'Fredna Lab Series',
    hsnCode: '90212900',
    gstRate: 12,
    uom: 'PCS',
    purchasePrice: 1000,
    sellingPrice: 1650,
    mrp: 1950,
    minStockLevel: 20,
    currentStock: 50,
    reservedStock: 0,
    batchTrackingEnabled: true,
    expiryTrackingEnabled: false,
    status: 'Active',
    defaultWarehouseId: 'WH-MUM',
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.products.filter((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return false
      const metrics = getProductStockMetrics(p, state.batches)
      if (stockFilter !== 'ALL' && metrics.stockStatus !== stockFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.hsnCode.includes(q)
      )
    })
  }, [state.products, state.batches, search, catFilter, stockFilter])

  const openAdd = () => {
    setEditing(null)
    setForm({
      sku: `FDS-NEW-${state.products.length + 101}`,
      name: '',
      category: 'Dental Crowns',
      brand: 'Fredna Lab Series',
      hsnCode: '90212900',
      gstRate: 12,
      uom: 'PCS',
      purchasePrice: 1200,
      sellingPrice: 1850,
      mrp: 2200,
      minStockLevel: 15,
      currentStock: 30,
      reservedStock: 0,
      batchTrackingEnabled: true,
      expiryTrackingEnabled: false,
      status: 'Active',
      defaultWarehouseId: 'WH-MUM',
    })
    setModalOpen(true)
  }

  const openEdit = (p: Product) => {
    setEditing(p)
    const { id: _id, ...rest } = p
    setForm(rest)
    setModalOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.sku.trim()) {
      notify('Validation Error', 'Product Name and SKU are required.', 'error')
      return
    }
    if (editing) {
      updateProduct({ ...form, id: editing.id })
    } else {
      addProduct(form)
    }
    setModalOpen(false)
  }

  const handleExport = () => {
    exportToExcel(
      filtered.map((p) => ({
        SKU: p.sku,
        'Product Name': p.name,
        Category: p.category,
        Brand: p.brand,
        'HSN Code': p.hsnCode,
        'GST %': p.gstRate,
        UOM: p.uom,
        'Purchase Price': p.purchasePrice,
        'Selling Price': p.sellingPrice,
        MRP: p.mrp,
        'Min Stock': p.minStockLevel,
        'Current Stock': p.currentStock,
        Status: p.status,
      })),
      'fredna-product-master',
      'Products'
    )
    notify('Exported to Excel', `Downloaded ${filtered.length} products as .xlsx`)
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const rows = await parseExcelFile(file)
      const parsed: Array<Omit<Product, 'id'>> = rows
        .filter((r) => r['Product Name'] || r['name'])
        .map((r, i) => ({
          sku: String(r['SKU'] || r['sku'] || `FDS-IMP-${Date.now()}-${i}`),
          name: String(r['Product Name'] || r['name']),
          category: (CATEGORIES.includes(String(r['Category']) as ProductCategory)
            ? String(r['Category'])
            : 'Dental Consumables') as ProductCategory,
          brand: String(r['Brand'] || 'Fredna Lab Series'),
          hsnCode: String(r['HSN Code'] || '90212900'),
          gstRate: (Number(r['GST %']) || 12) as GSTRate,
          uom: (UOMS.includes(String(r['UOM']) as UnitOfMeasurement) ? String(r['UOM']) : 'PCS') as UnitOfMeasurement,
          purchasePrice: Number(r['Purchase Price']) || 500,
          sellingPrice: Number(r['Selling Price']) || 850,
          mrp: Number(r['MRP']) || 1000,
          minStockLevel: Number(r['Min Stock']) || 10,
          currentStock: Number(r['Current Stock']) || 25,
          reservedStock: 0,
          batchTrackingEnabled: true,
          expiryTrackingEnabled: true,
          status: 'Active',
          defaultWarehouseId: 'WH-MUM',
        }))
      if (parsed.length === 0) {
        notify('Import Empty', 'No valid product rows found in spreadsheet.', 'warning')
      } else {
        importProducts(parsed)
      }
    } catch {
      notify('Import Failed', 'Unable to read spreadsheet file.', 'error')
    }
    e.target.value = ''
  }

  const columns: ColumnDef<Product>[] = [
    {
      key: 'sku',
      header: 'SKU',
      sortValue: (p) => p.sku,
      render: (p) => <span className="font-mono text-[11px] font-semibold text-navy-900">{p.sku}</span>,
    },
    {
      key: 'name',
      header: 'Product Name & Brand',
      sortValue: (p) => p.name,
      render: (p) => (
        <div>
          <div className="font-medium text-slate-900">{p.name}</div>
          <div className="text-[11px] text-slate-500">
            {p.brand} • HSN {p.hsnCode} ({p.gstRate}% GST)
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      sortValue: (p) => p.category,
      render: (p) => <Badge variant="blue">{p.category}</Badge>,
    },
    {
      key: 'purchase',
      header: 'Purchase',
      align: 'right',
      sortValue: (p) => p.purchasePrice,
      render: (p) => formatINR(p.purchasePrice),
    },
    {
      key: 'selling',
      header: 'Selling Rate',
      align: 'right',
      sortValue: (p) => p.sellingPrice,
      render: (p) => <span className="font-semibold text-slate-900">{formatINR(p.sellingPrice)}</span>,
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      sortValue: (p) => p.currentStock,
      render: (p) => (
        <div>
          <span className="font-bold text-slate-900">
            {p.currentStock} {p.uom}
          </span>
          <div className="text-[10px] text-slate-400">Min: {p.minStockLevel}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Stock Status',
      render: (p) => <StatusBadge status={getProductStockMetrics(p, state.batches).stockStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => navigate(`/inventory/products/${p.id}`)} title="View Details">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openEdit(p)} title="Edit Product">
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Product Master"
        subtitle={`${state.products.length} dental SKUs across crowns, caps, aligners, zirconia, implants & consumables`}
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleImport}
            />
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Import Excel
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button variant="accent" size="sm" onClick={openAdd}>
              <Plus className="h-3.5 w-3.5" /> Add Product
            </Button>
          </>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, brand, or HSN code..."
            className="pl-8"
          />
        </div>
        <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-48">
          <option value="ALL">All Categories ({state.products.length})</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="w-44">
          <option value="ALL">All Stock Statuses</option>
          <option value="Optimal">Optimal</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Critical Low">Critical Low</option>
          <option value="Out of Stock">Out of Stock</option>
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(p) => p.id}
        pageSize={15}
        onRowClick={(p) => navigate(`/inventory/products/${p.id}`)}
      />

      {/* Add / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit Product — ${editing.sku}` : 'Add New Dental Product'}</DialogTitle>
            <DialogDescription>Configure SKU, HSN/GST taxation, pricing, and batch/expiry controls.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">SKU / Product Code *</label>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Product Name *</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Category</label>
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Brand</label>
              <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">HSN Code</label>
              <Input value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-medium text-slate-700">GST Rate</label>
                <Select
                  value={String(form.gstRate)}
                  onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) as GSTRate })}
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">UOM</label>
                <Select
                  value={form.uom}
                  onChange={(e) => setForm({ ...form, uom: e.target.value as UnitOfMeasurement })}
                >
                  {UOMS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Purchase Price (₹)</label>
              <Input
                type="number"
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Selling Price (₹)</label>
              <Input
                type="number"
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">MRP (₹)</label>
              <Input type="number" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: Number(e.target.value) })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-medium text-slate-700">Min Stock Level</label>
                <Input
                  type="number"
                  value={form.minStockLevel}
                  onChange={(e) => setForm({ ...form, minStockLevel: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Current Stock</label>
                <Input
                  type="number"
                  value={form.currentStock}
                  onChange={(e) => setForm({ ...form, currentStock: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="flex items-center gap-4 pt-2 sm:col-span-2">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.batchTrackingEnabled}
                  onChange={(e) => setForm({ ...form, batchTrackingEnabled: e.target.checked })}
                />
                Batch Tracking Enabled
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.expiryTrackingEnabled}
                  onChange={(e) => setForm({ ...form, expiryTrackingEnabled: e.target.checked })}
                />
                Expiry Tracking Enabled
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                {editing ? 'Save Changes' : 'Create Product'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
