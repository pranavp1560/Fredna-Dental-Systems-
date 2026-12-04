import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { GoodsReceiptNote } from '@/types/erp'

export function GoodsReceiptPage() {
  const { state, recordGoodsReceipt } = useERP()
  const [searchParams, setSearchParams] = useSearchParams()
  const [open, setOpen] = useState(false)

  const openPOs = useMemo(
    () => state.purchaseOrders.filter((p) => p.status !== 'Received' && p.status !== 'Cancelled'),
    [state.purchaseOrders]
  )

  const [poId, setPoId] = useState(openPOs[0]?.id || '')
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '')
  const [warehouseId, setWarehouseId] = useState(state.warehouses[0]?.id || 'WH-MUM')
  const [challanNo, setChallanNo] = useState(`DC-SUP-${Date.now().toString().slice(-4)}`)
  const [grnItems, setGrnItems] = useState<GoodsReceiptNote['items']>([])

  const loadFromPO = (selectedPoId: string) => {
    setPoId(selectedPoId)
    const po = state.purchaseOrders.find((p) => p.id === selectedPoId)
    if (po) {
      setSupplierId(po.supplierId)
      setWarehouseId(po.warehouseId)
      setGrnItems(
        po.items.map((it, idx) => ({
          productId: it.productId,
          sku: it.sku,
          productName: it.productName,
          qtyReceived: it.qty,
          batchNumber: `B26-${Date.now().toString().slice(-3)}-${idx + 1}`,
          mfgDate: addDaysISO(toISODate(), -30),
          expiryDate: addDaysISO(toISODate(), 540),
          purchaseCost: it.rate,
          gstRate: it.gstRate,
        }))
      )
    } else {
      const p = state.products[0]
      setGrnItems([
        {
          productId: p.id,
          sku: p.sku,
          productName: p.name,
          qtyReceived: 10,
          batchNumber: `B26-${Date.now().toString().slice(-4)}`,
          mfgDate: addDaysISO(toISODate(), -20),
          expiryDate: addDaysISO(toISODate(), 540),
          purchaseCost: p.purchasePrice,
          gstRate: p.gstRate,
        },
      ])
    }
  }

  useEffect(() => {
    const qPo = searchParams.get('po')
    if (qPo) {
      loadFromPO(qPo)
      setOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const openModal = () => {
    loadFromPO(openPOs[0]?.id || '')
    setOpen(true)
  }

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault()
    if (grnItems.length === 0) return
    recordGoodsReceipt({
      poId: poId || undefined,
      supplierId,
      warehouseId,
      grnDate: toISODate(),
      supplierChallanNo: challanNo,
      items: grnItems,
    })
    setOpen(false)
  }

  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s.name])), [state.suppliers])
  const whMap = useMemo(() => new Map(state.warehouses.map((w) => [w.id, w.name])), [state.warehouses])

  const columns: ColumnDef<GoodsReceiptNote>[] = [
    { key: 'num', header: 'GRN #', render: (g) => <span className="font-mono font-semibold text-navy-900">{g.grnNumber}</span> },
    { key: 'date', header: 'GRN Date', render: (g) => formatDate(g.grnDate) },
    { key: 'po', header: 'PO Ref', render: (g) => <span className="font-mono">{g.poNumber || 'Direct Receipt'}</span> },
    { key: 'sup', header: 'Supplier', render: (g) => supplierMap.get(g.supplierId) || '-' },
    { key: 'wh', header: 'Warehouse', render: (g) => whMap.get(g.warehouseId) || g.warehouseId },
    { key: 'items', header: 'Batches', align: 'center', render: (g) => `${g.items.length} Batch(es)` },
    { key: 'val', header: 'Total Value', align: 'right', render: (g) => <span className="font-semibold">{formatINR(g.totalValue)}</span> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Goods Receipt Note (GRN)"
        subtitle="Receive stock with batch numbers & expiry dates — automatically updates inventory, batches & stock ledger"
        actions={
          <Button variant="accent" size="sm" onClick={openModal}>
            <Plus className="h-3.5 w-3.5" /> Record Goods Receipt
          </Button>
        }
      />

      <DataTable data={state.grns} columns={columns} keyExtractor={(g) => g.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Record Goods Receipt (Auto-Updates Stock & Batches)</DialogTitle>
            <DialogDescription>Select an open Purchase Order or record direct supplier inward challan.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirm} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="font-medium text-slate-700">Purchase Order</label>
                <Select value={poId} onChange={(e) => loadFromPO(e.target.value)}>
                  <option value="">Direct Inward (No PO)</option>
                  {openPOs.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.poNumber} — {supplierMap.get(po.supplierId)}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Supplier</label>
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  {state.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Warehouse</label>
                <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                  {state.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Supplier Challan #</label>
                <Input value={challanNo} onChange={(e) => setChallanNo(e.target.value)} required />
              </div>
            </div>

            <div className="overflow-x-auto rounded border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="p-2 text-left">Product</th>
                    <th className="p-2 text-right w-20">Qty</th>
                    <th className="p-2 text-left w-32">Batch #</th>
                    <th className="p-2 text-left">Mfg Date</th>
                    <th className="p-2 text-left">Expiry Date</th>
                    <th className="p-2 text-right w-24">Cost (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {grnItems.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`}>
                      <td className="p-1.5 font-medium">{it.productName}</td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          min={1}
                          value={it.qtyReceived}
                          onChange={(e) => {
                            const copy = [...grnItems]
                            copy[idx] = { ...copy[idx], qtyReceived: Number(e.target.value) }
                            setGrnItems(copy)
                          }}
                          className="h-8 text-right"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          value={it.batchNumber}
                          onChange={(e) => {
                            const copy = [...grnItems]
                            copy[idx] = { ...copy[idx], batchNumber: e.target.value }
                            setGrnItems(copy)
                          }}
                          className="h-8 font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="date"
                          value={it.mfgDate}
                          onChange={(e) => {
                            const copy = [...grnItems]
                            copy[idx] = { ...copy[idx], mfgDate: e.target.value }
                            setGrnItems(copy)
                          }}
                          className="h-8"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="date"
                          value={it.expiryDate}
                          onChange={(e) => {
                            const copy = [...grnItems]
                            copy[idx] = { ...copy[idx], expiryDate: e.target.value }
                            setGrnItems(copy)
                          }}
                          className="h-8"
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="number"
                          value={it.purchaseCost}
                          onChange={(e) => {
                            const copy = [...grnItems]
                            copy[idx] = { ...copy[idx], purchaseCost: Number(e.target.value) }
                            setGrnItems(copy)
                          }}
                          className="h-8 text-right"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="success">Confirm Receipt & Update Inventory</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
