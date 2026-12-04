import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Truck } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getExpiryStatus, suggestFEFOBatches } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { SalesOrder } from '@/types/erp'

export function DispatchPage() {
  const { state, dispatchSalesOrder } = useERP()
  const [dispatchingOrder, setDispatchingOrder] = useState<SalesOrder | null>(null)
  const [batchPicks, setBatchPicks] = useState<Record<string, { batchId: string; batchNumber: string }>>({})

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const pendingOrders = useMemo(
    () => state.salesOrders.filter((o) => o.status === 'Confirmed' || o.status === 'Processing'),
    [state.salesOrders]
  )
  const dispatchedOrders = useMemo(
    () => state.salesOrders.filter((o) => o.status === 'Dispatched' || o.status === 'Invoiced' || o.status === 'Completed').slice(0, 15),
    [state.salesOrders]
  )

  const openDispatchDialog = (order: SalesOrder) => {
    const initialPicks: Record<string, { batchId: string; batchNumber: string }> = {}
    order.items.forEach((it) => {
      const fefo = suggestFEFOBatches(it.productId, it.qty, state.batches)
      if (fefo[0]) {
        initialPicks[it.id] = { batchId: fefo[0].batch.id, batchNumber: fefo[0].batch.batchNumber }
      }
    })
    setBatchPicks(initialPicks)
    setDispatchingOrder(order)
  }

  const confirmDispatch = () => {
    if (!dispatchingOrder) return
    const res = dispatchSalesOrder(dispatchingOrder.id, batchPicks)
    if (res.ok) setDispatchingOrder(null)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Delivery & Dispatch (FEFO Allocation)"
        subtitle="Allocate batches using First-Expiry-First-Out suggestions; expired stock is locked from dispatch"
      />

      <Card>
        <CardHeader>
          <CardTitle>Pending Dispatch Queue ({pendingOrders.length})</CardTitle>
          <CardDescription>Confirmed & Processing orders awaiting warehouse batch allocation</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2 text-left">Order #</th>
                <th className="py-2 text-left">Date</th>
                <th className="py-2 text-left">Customer</th>
                <th className="py-2 text-center">Items</th>
                <th className="py-2 text-right">Value</th>
                <th className="py-2 text-center">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pendingOrders.map((ord) => (
                <tr key={ord.id}>
                  <td className="py-2.5 font-mono font-semibold text-navy-900">{ord.orderNumber}</td>
                  <td className="py-2.5">{formatDate(ord.orderDate)}</td>
                  <td className="py-2.5 font-medium">{customerMap.get(ord.customerId)?.name}</td>
                  <td className="py-2.5 text-center">{ord.items.length} SKUs</td>
                  <td className="py-2.5 text-right font-semibold">{formatINR(ord.grandTotal)}</td>
                  <td className="py-2.5 text-center"><StatusBadge status={ord.status} /></td>
                  <td className="py-2.5 text-right">
                    <Button size="sm" variant="accent" onClick={() => openDispatchDialog(ord)}>
                      <Truck className="h-3.5 w-3.5" /> Allocate & Dispatch
                    </Button>
                  </td>
                </tr>
              ))}
              {pendingOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">All confirmed orders have been dispatched!</td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Delivery Challans & Dispatches</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2 text-left">Challan #</th>
                <th className="py-2 text-left">Order #</th>
                <th className="py-2 text-left">Dispatch Date</th>
                <th className="py-2 text-left">Customer</th>
                <th className="py-2 text-right">Value</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dispatchedOrders.map((ord) => (
                <tr key={ord.id}>
                  <td className="py-2 font-mono font-semibold">{ord.deliveryChallanNumber || `DC-${ord.orderNumber}`}</td>
                  <td className="py-2 font-mono">{ord.orderNumber}</td>
                  <td className="py-2">{formatDate(ord.dispatchDate || ord.orderDate)}</td>
                  <td className="py-2">{customerMap.get(ord.customerId)?.name}</td>
                  <td className="py-2 text-right font-medium">{formatINR(ord.grandTotal)}</td>
                  <td className="py-2 text-right"><StatusBadge status={ord.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* FEFO Batch Allocation Modal */}
      <Dialog open={Boolean(dispatchingOrder)} onOpenChange={(o) => !o && setDispatchingOrder(null)}>
        <DialogContent className="max-w-3xl">
          {dispatchingOrder && (
            <>
              <DialogHeader>
                <DialogTitle>FEFO Batch Allocation — {dispatchingOrder.orderNumber}</DialogTitle>
                <DialogDescription>
                  Earliest non-expired batches are auto-selected. Expired batches are disabled to ensure dental compliance.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                {dispatchingOrder.items.map((it) => {
                  const allBatches = state.batches
                    .filter((b) => b.productId === it.productId && b.qtyAvailable > 0)
                    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
                  const picked = batchPicks[it.id]

                  return (
                    <div key={it.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{it.productName}</div>
                          <div className="text-[11px] text-slate-500">
                            SKU: {it.sku} • Required Qty: <strong>{it.qty} {it.uom}</strong>
                          </div>
                        </div>
                        {allBatches.length > 0 ? (
                          <div className="w-72">
                            <Select
                              value={picked?.batchId || ''}
                              onChange={(e) => {
                                const b = allBatches.find((x) => x.id === e.target.value)
                                if (b) setBatchPicks((prev) => ({ ...prev, [it.id]: { batchId: b.id, batchNumber: b.batchNumber } }))
                              }}
                            >
                              {allBatches.map((b) => {
                                const exp = getExpiryStatus(b.expiryDate)
                                const isExpired = exp.status === 'Expired'
                                return (
                                  <option key={b.id} value={b.id} disabled={isExpired}>
                                    {b.batchNumber} | Exp: {formatDate(b.expiryDate)} | Avail: {b.qtyAvailable}{' '}
                                    {isExpired ? '⛔ EXPIRED (BLOCKED)' : `(${exp.status})`}
                                  </option>
                                )
                              })}
                            </Select>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Non-Batch SKU
                          </span>
                        )}
                      </div>
                      {allBatches.some((b) => getExpiryStatus(b.expiryDate).status === 'Expired') && (
                        <div className="mt-2 flex items-center gap-1.5 rounded bg-red-50 px-2.5 py-1 text-[11px] text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" /> Expired batch detected for this SKU and automatically excluded from FEFO selection.
                        </div>
                      )}
                    </div>
                  )
                })}

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setDispatchingOrder(null)}>Cancel</Button>
                  <Button variant="accent" onClick={confirmDispatch}>
                    <Truck className="h-3.5 w-3.5" /> Confirm Dispatch & Update Stock Ledger
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
