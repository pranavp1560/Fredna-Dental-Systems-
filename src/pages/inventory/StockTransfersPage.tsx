import React, { useMemo, useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { StockTransfer } from '@/types/erp'

export function StockTransfersPage() {
  const { state, createStockTransfer, notify } = useERP()
  const [open, setOpen] = useState(false)
  const [productId, setProductId] = useState(state.products[0]?.id || '')
  const [fromWh, setFromWh] = useState(state.warehouses[0]?.id || 'WH-MUM')
  const [toWh, setToWh] = useState(state.warehouses[1]?.id || 'WH-PUN')
  const [qty, setQty] = useState(5)
  const [remarks, setRemarks] = useState('Regional stock replenishment')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])
  const whMap = useMemo(() => new Map(state.warehouses.map((w) => [w.id, w.name])), [state.warehouses])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const res = createStockTransfer({
      date: toISODate(),
      productId,
      fromWarehouseId: fromWh,
      toWarehouseId: toWh,
      quantity: qty,
      remarks,
    })
    if (!res.ok) {
      notify('Invalid Transfer', res.message, 'error')
      return
    }
    setOpen(false)
  }

  const columns: ColumnDef<StockTransfer>[] = [
    { key: 'num', header: 'Transfer #', render: (r) => <span className="font-mono font-semibold">{r.transferNumber}</span> },
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'prod', header: 'Product', render: (r) => productMap.get(r.productId)?.name || r.productId },
    {
      key: 'route',
      header: 'Route',
      render: (r) => (
        <span className="inline-flex items-center gap-1.5 text-xs">
          <span>{whMap.get(r.fromWarehouseId)}</span>
          <ArrowRight className="h-3 w-3 text-blue-600" />
          <span className="font-medium">{whMap.get(r.toWarehouseId)}</span>
        </span>
      ),
    },
    { key: 'qty', header: 'Qty', align: 'right', render: (r) => <span className="font-bold">{r.quantity}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'rem', header: 'Remarks', render: (r) => r.remarks || '-' },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inter-Warehouse Stock Transfer"
        subtitle="Move dental inventory across Mumbai, Pune, and Nagpur depots"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New Stock Transfer
          </Button>
        }
      />

      <DataTable data={state.stockTransfers} columns={columns} keyExtractor={(r) => r.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New Stock Transfer</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Product</label>
              <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700">From Warehouse</label>
                <Select value={fromWh} onChange={(e) => setFromWh(e.target.value)}>
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">To Warehouse</label>
                <Select value={toWh} onChange={(e) => setToWh(e.target.value)}>
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Quantity</label>
              <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Remarks</label>
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Transfer Stock</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
