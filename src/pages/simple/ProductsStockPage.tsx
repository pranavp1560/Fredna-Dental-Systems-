import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Edit3, PackagePlus, Plus, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getExpiryStatus, getProductStockMetrics } from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import type { GSTRate, Product, ProductCategory, UnitOfMeasurement } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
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

export function ProductsStockPage() {
  const { state, addProduct, updateProduct, recordGoodsReceipt, notify } = useERP()
  const [searchParams] = useSearchParams()

  const [tab, setTab] = useState<'all' | 'low' | 'expiry'>('all')
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('ALL')

  // Add / Edit Product Modal
  const [prodModalOpen, setProdModalOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [form, setForm] = useState<Omit<Product, 'id'>>({
    sku: '',
    name: '',
    category: 'Dental Crowns',
    brand: 'Fredna Lab Series',
    hsnCode: '90212900',
    gstRate: 12,
    uom: 'PCS',
    purchasePrice: 1100,
    sellingPrice: 1850,
    mrp: 2200,
    minStockLevel: 15,
    currentStock: 30,
    reservedStock: 0,
    batchTrackingEnabled: true,
    expiryTrackingEnabled: true,
    status: 'Active',
    defaultWarehouseId: 'WH-MUM',
  })

  // Stock Inward Modal
  const [inwardOpen, setInwardOpen] = useState(false)
  const [inwardProductId, setInwardProductId] = useState(state.products[0]?.id || '')
  const [inwardSupplierId, setInwardSupplierId] = useState(state.suppliers[0]?.id || '')
  const [inwardQty, setInwardQty] = useState(20)
  const [inwardBatch, setInwardBatch] = useState(`B26-${Date.now().toString().slice(-4)}`)
  const [inwardExpiry, setInwardExpiry] = useState(addDaysISO(toISODate(), 365))
  const [inwardCost, setInwardCost] = useState(state.products[0]?.purchasePrice || 1000)

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t === 'low' || t === 'expiry') setTab(t)
    const q = searchParams.get('q')
    if (q) setSearch(q)
  }, [searchParams])

  // Map each product to its earliest-expiry active batch so table shows Batch Number & Expiry Date directly
  const productRows = useMemo(() => {
    return state.products.map((p) => {
      const batches = state.batches
        .filter((b) => b.productId === p.id && b.qtyAvailable > 0)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
      const primaryBatch = batches[0]
      const metrics = getProductStockMetrics(p, state.batches)
      const expInfo = primaryBatch
        ? getExpiryStatus(primaryBatch.expiryDate)
        : { status: 'No Expiry' as const, daysRemaining: 9999 }
      return {
        product: p,
        primaryBatch,
        metrics,
        expInfo,
      }
    })
  }, [state.products, state.batches])

  const lowCount = useMemo(
    () => productRows.filter((r) => r.product.currentStock <= r.product.minStockLevel).length,
    [productRows]
  )
  const expiryAlertCount = useMemo(
    () =>
      productRows.filter(
        (r) =>
          r.expInfo.status === 'Expired' ||
          r.expInfo.status === 'Expiring in 30 Days' ||
          r.expInfo.status === 'Expiring in 60 Days' ||
          r.expInfo.status === 'Expiring in 90 Days'
      ).length,
    [productRows]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return productRows.filter((r) => {
      if (tab === 'low' && r.product.currentStock > r.product.minStockLevel) return false
      if (
        tab === 'expiry' &&
        r.expInfo.status !== 'Expired' &&
        r.expInfo.status !== 'Expiring in 30 Days' &&
        r.expInfo.status !== 'Expiring in 60 Days' &&
        r.expInfo.status !== 'Expiring in 90 Days'
      ) {
        return false
      }
      if (catFilter !== 'ALL' && r.product.category !== catFilter) return false
      if (!q) return true
      return (
        r.product.name.toLowerCase().includes(q) ||
        r.product.sku.toLowerCase().includes(q) ||
        r.product.category.toLowerCase().includes(q) ||
        (r.primaryBatch?.batchNumber.toLowerCase().includes(q) ?? false)
      )
    })
  }, [productRows, tab, catFilter, search])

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
      expiryTrackingEnabled: true,
      status: 'Active',
      defaultWarehouseId: 'WH-MUM',
    })
    setProdModalOpen(true)
  }

  const openEdit = (p: Product) => {
    setEditing(p)
    const { id: _id, ...rest } = p
    setForm(rest)
    setProdModalOpen(true)
  }

  const openInwardForProduct = (p?: Product) => {
    const target = p || state.products[0]
    if (target) {
      setInwardProductId(target.id)
      setInwardCost(target.purchasePrice)
    }
    setInwardQty(20)
    setInwardBatch(`B26-${Date.now().toString().slice(-4)}`)
    setInwardExpiry(addDaysISO(toISODate(), 365))
    setInwardOpen(true)
  }

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.sku.trim()) {
      notify('Validation Error', 'Product Name and SKU are required.', 'error')
      return
    }
    if (editing) updateProduct({ ...form, id: editing.id })
    else addProduct(form)
    setProdModalOpen(false)
  }

  const handleSaveInward = (e: React.FormEvent) => {
    e.preventDefault()
    const prod = state.products.find((p) => p.id === inwardProductId)
    if (!prod || inwardQty <= 0) return
    recordGoodsReceipt({
      supplierId: inwardSupplierId,
      warehouseId: prod.defaultWarehouseId,
      grnDate: toISODate(),
      supplierChallanNo: `INW-${Date.now().toString().slice(-4)}`,
      items: [
        {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          qtyReceived: inwardQty,
          batchNumber: inwardBatch,
          mfgDate: addDaysISO(toISODate(), -30),
          expiryDate: inwardExpiry,
          purchaseCost: inwardCost,
          gstRate: prod.gstRate,
        },
      ],
    })
    setInwardOpen(false)
  }

  type Row = (typeof productRows)[number]

  const columns: ColumnDef<Row>[] = [
    {
      key: 'name',
      header: 'Product Name',
      sortValue: (r) => r.product.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.product.name}</div>
          <div className="text-[11px] text-slate-500">
            {r.product.brand} • GST {r.product.gstRate}%
          </div>
        </div>
      ),
    },
    {
      key: 'sku',
      header: 'SKU',
      sortValue: (r) => r.product.sku,
      render: (r) => <span className="whitespace-nowrap font-mono text-[11px] font-semibold text-navy-900">{r.product.sku}</span>,
    },
    {
      key: 'cat',
      header: 'Category',
      sortValue: (r) => r.product.category,
      render: (r) => <Badge variant="blue">{r.product.category}</Badge>,
    },
    {
      key: 'pur',
      header: 'Purchase',
      align: 'right',
      sortValue: (r) => r.product.purchasePrice,
      render: (r) => <span className="whitespace-nowrap">{formatINR(r.product.purchasePrice)}</span>,
    },
    {
      key: 'sell',
      header: 'Selling',
      align: 'right',
      sortValue: (r) => r.product.sellingPrice,
      render: (r) => <span className="whitespace-nowrap font-semibold text-slate-900">{formatINR(r.product.sellingPrice)}</span>,
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      sortValue: (r) => r.metrics.availableQty,
      render: (r) => (
        <span className="whitespace-nowrap font-bold text-slate-900">
          {r.metrics.availableQty} {r.product.uom}
        </span>
      ),
    },
    {
      key: 'batch',
      header: 'Batch #',
      render: (r) =>
        r.primaryBatch ? (
          <span className="whitespace-nowrap font-mono text-[11px] font-medium text-slate-700">{r.primaryBatch.batchNumber}</span>
        ) : (
          <span className="text-slate-400">-</span>
        ),
    },
    {
      key: 'expiry',
      header: 'Expiry',
      sortValue: (r) => r.primaryBatch?.expiryDate || '9999-12-31',
      render: (r) =>
        r.primaryBatch && r.product.expiryTrackingEnabled ? (
          <div className="whitespace-nowrap">
            <div className="text-xs">{formatDate(r.primaryBatch.expiryDate)}</div>
            {r.expInfo.status !== 'Good Stock' && r.expInfo.status !== 'No Expiry' && (
              <StatusBadge status={r.expInfo.status} />
            )}
          </div>
        ) : (
          <span className="whitespace-nowrap text-[11px] text-slate-400">Non-Expiring</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.metrics.stockStatus} />,
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => openInwardForProduct(r.product)} title="Stock Inward">
            <PackagePlus className="h-3.5 w-3.5 text-emerald-600" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openEdit(r.product)} title="Edit Product">
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products & Stock Management"
        subtitle={`${state.products.length} dental products with batch tracking, stock inward & expiry alerts`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => openInwardForProduct()}>
              <PackagePlus className="h-3.5 w-3.5" /> Stock Inward
            </Button>
            <Button variant="accent" size="sm" onClick={openAdd}>
              <Plus className="h-3.5 w-3.5" /> Add Product
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="all">All Products ({state.products.length})</TabsTrigger>
          <TabsTrigger value="low">Low Stock Alerts ({lowCount})</TabsTrigger>
          <TabsTrigger value="expiry" className="gap-1">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Expiry Alerts ({expiryAlertCount})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, category or batch number..."
            className="pl-8"
          />
        </div>
        <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-52">
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(r) => r.product.id} pageSize={15} compact />

      {/* Add / Edit Product Modal */}
      <Dialog open={prodModalOpen} onOpenChange={setProdModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit Product — ${editing.sku}` : 'Add New Dental Product'}</DialogTitle>
            <DialogDescription>Manage pricing, GST slab, minimum reorder stock, and expiry tracking.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProduct} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="font-medium text-slate-700">SKU *</label>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required />
            </div>
            <div>
              <label className="font-medium text-slate-700">Product Name *</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="font-medium text-slate-700">Category</label>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="font-medium text-slate-700">Brand</label>
              <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-medium text-slate-700">GST Rate</label>
                <Select value={String(form.gstRate)} onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) as GSTRate })}>
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>{r}%</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Unit</label>
                <Select value={form.uom} onChange={(e) => setForm({ ...form, uom: e.target.value as UnitOfMeasurement })}>
                  {UOMS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label className="font-medium text-slate-700">Purchase Price (₹)</label>
              <Input type="number" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} />
            </div>
            <div>
              <label className="font-medium text-slate-700">Selling Price (₹)</label>
              <Input type="number" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })} />
            </div>
            <div>
              <label className="font-medium text-slate-700">Available Stock</label>
              <Input type="number" value={form.currentStock} onChange={(e) => setForm({ ...form, currentStock: Number(e.target.value) })} />
            </div>
            <div>
              <label className="font-medium text-slate-700">Minimum Stock Alert Level</label>
              <Input type="number" value={form.minStockLevel} onChange={(e) => setForm({ ...form, minStockLevel: Number(e.target.value) })} />
            </div>
            <div className="flex items-center gap-4 pt-2 sm:col-span-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.expiryTrackingEnabled}
                  onChange={(e) => setForm({ ...form, expiryTrackingEnabled: e.target.checked })}
                />
                Track Batch Expiry Date
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t pt-3 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setProdModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">{editing ? 'Save Product' : 'Add Product'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Stock Inward Modal */}
      <Dialog open={inwardOpen} onOpenChange={setInwardOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Stock Inward</DialogTitle>
            <DialogDescription>Add received supplier stock with batch number & expiry date.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveInward} className="space-y-3 text-xs">
            <div>
              <label className="font-medium text-slate-700">Dental Product</label>
              <Select
                value={inwardProductId}
                onChange={(e) => {
                  setInwardProductId(e.target.value)
                  const p = state.products.find((x) => x.id === e.target.value)
                  if (p) setInwardCost(p.purchasePrice)
                }}
              >
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Cur: {p.currentStock})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="font-medium text-slate-700">Supplier</label>
              <Select value={inwardSupplierId} onChange={(e) => setInwardSupplierId(e.target.value)}>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-slate-700">Quantity Received</label>
                <Input type="number" min={1} value={inwardQty} onChange={(e) => setInwardQty(Number(e.target.value))} required />
              </div>
              <div>
                <label className="font-medium text-slate-700">Purchase Cost (₹)</label>
                <Input type="number" min={0} value={inwardCost} onChange={(e) => setInwardCost(Number(e.target.value))} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-slate-700">Batch Number</label>
                <Input value={inwardBatch} onChange={(e) => setInwardBatch(e.target.value)} required />
              </div>
              <div>
                <label className="font-medium text-slate-700">Expiry Date</label>
                <Input type="date" value={inwardExpiry} onChange={(e) => setInwardExpiry(e.target.value)} required />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setInwardOpen(false)}>Cancel</Button>
              <Button type="submit" variant="success">Confirm Stock Inward</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
