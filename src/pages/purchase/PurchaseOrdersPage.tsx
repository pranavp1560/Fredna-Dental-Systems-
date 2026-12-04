import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackagePlus, Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateLineItem } from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import type { LineItemBase, PurchaseOrder } from '@/types/erp'

export function PurchaseOrdersPage() {
  const { state, createPurchaseOrder } = useERP()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '')
  const [warehouseId, setWarehouseId] = useState(state.warehouses[0]?.id || 'WH-MUM')
  const [poDate, setPoDate] = useState(toISODate())
  const [expectedDate, setExpectedDate] = useState(addDaysISO(toISODate(), 7))
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const p = state.products[0]
    const s = state.suppliers[0]
    return p && s
      ? [
          calculateLineItem(
            { id: 'POI-1', product: p, qty: 20, rate: p.purchasePrice },
            state.companySettings.stateCode,
            s.stateCode
          ),
        ]
      : []
  })

  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])
  const selectedSupplier = supplierMap.get(supplierId)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!supplierId || items.length === 0) return
    createPurchaseOrder({ supplierId, warehouseId, poDate, expectedDate, items })
    setOpen(false)
  }

  const columns: ColumnDef<PurchaseOrder>[] = [
    { key: 'num', header: 'PO #', render: (p) => <span className="font-mono font-semibold text-navy-900">{p.poNumber}</span> },
    { key: 'date', header: 'PO Date', render: (p) => formatDate(p.poDate) },
    { key: 'exp', header: 'Expected Delivery', render: (p) => formatDate(p.expectedDate) },
    { key: 'sup', header: 'Supplier', render: (p) => supplierMap.get(p.supplierId)?.name || '-' },
    { key: 'tot', header: 'PO Value', align: 'right', render: (p) => <span className="font-semibold">{formatINR(p.grandTotal)}</span> },
    { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'act',
      header: 'Goods Receipt',
      align: 'right',
      render: (p) =>
        p.status !== 'Received' && p.status !== 'Cancelled' ? (
          <Button size="sm" variant="outline" onClick={() => navigate(`/purchase/grn?po=${p.id}`)}>
            <PackagePlus className="h-3.5 w-3.5" /> Receive GRN
          </Button>
        ) : (
          <span className="text-[11px] text-emerald-700 font-medium">Received</span>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchase Orders"
        subtitle="Procure dental crowns, aligner sheets, implants & consumables from suppliers"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Create Purchase Order
          </Button>
        }
      />

      <DataTable data={state.purchaseOrders} columns={columns} keyExtractor={(p) => p.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Create Purchase Order</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium">Supplier</label>
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  {state.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.state})</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium">PO Date</label>
                <Input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium">Expected Delivery</label>
                <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium">Receiving Warehouse</label>
              <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="max-w-xs">
                {state.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </Select>
            </div>
            <LineItemsEditor
              products={state.products}
              items={items}
              onChange={setItems}
              companyStateCode={state.companySettings.stateCode}
              partyStateCode={selectedSupplier?.stateCode || '27'}
              usePurchasePrice
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Issue Purchase Order</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
