import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { StockAdjustment } from '@/types/erp'

export function StockAdjustmentsPage() {
  const { state, createStockAdjustment } = useERP()
  const [open, setOpen] = useState(false)
  const [productId, setProductId] = useState(state.products[0]?.id || '')
  const [warehouseId, setWarehouseId] = useState(state.warehouses[0]?.id || 'WH-MUM')
  const [adjType, setAdjType] = useState<StockAdjustment['adjustmentType']>('Damage / Expiry Write-Off')
  const [quantity, setQuantity] = useState(1)
  const [reason, setReason] = useState('Damaged sterile packaging found in warehouse audit')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])
  const whMap = useMemo(() => new Map(state.warehouses.map((w) => [w.id, w.name])), [state.warehouses])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!productId || quantity <= 0) return
    createStockAdjustment({
      date: toISODate(),
      productId,
      warehouseId,
      adjustmentType: adjType,
      quantity,
      reason,
    })
    setOpen(false)
  }

  const columns: ColumnDef<StockAdjustment>[] = [
    { key: 'num', header: 'Adjustment #', render: (r) => <span className="font-mono font-semibold">{r.adjustmentNumber}</span> },
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'prod', header: 'Product', render: (r) => productMap.get(r.productId)?.name || r.productId },
    { key: 'wh', header: 'Warehouse', render: (r) => whMap.get(r.warehouseId) || r.warehouseId },
    { key: 'type', header: 'Type', render: (r) => <StatusBadge status={r.adjustmentType} /> },
    { key: 'qty', header: 'Qty', align: 'right', render: (r) => <span className="font-bold">{r.quantity}</span> },
    { key: 'reason', header: 'Reason', render: (r) => r.reason },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stock Adjustments & Write-Offs"
        subtitle="Record physical stock reconciliations, damage, or expired batch write-offs"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New Stock Adjustment
          </Button>
        }
      />

      <DataTable data={state.stockAdjustments} columns={columns} keyExtractor={(r) => r.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Stock Adjustment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Dental Product</label>
              <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Stock: {p.currentStock})
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Adjustment Type</label>
                <Select value={adjType} onChange={(e) => setAdjType(e.target.value as StockAdjustment['adjustmentType'])}>
                  <option value="Damage / Expiry Write-Off">Damage / Expiry Write-Off</option>
                  <option value="Decrease">Decrease (Shortage)</option>
                  <option value="Increase">Increase (Surplus)</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Quantity</label>
                <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Warehouse</label>
              <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {state.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Reason / Audit Remark</label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Post Adjustment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
