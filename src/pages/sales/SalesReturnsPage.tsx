import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateLineItem } from '@/lib/erp-engine'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { SalesReturn } from '@/types/erp'

export function SalesReturnsPage() {
  const { state, recordSalesReturn, notify } = useERP()
  const [open, setOpen] = useState(false)

  const activeInvoices = useMemo(
    () => state.salesInvoices.filter((i) => i.status !== 'Cancelled'),
    [state.salesInvoices]
  )
  const [invoiceId, setInvoiceId] = useState(activeInvoices[0]?.id || '')
  const [condition, setCondition] = useState<'Resalable' | 'Damaged' | 'Expired'>('Resalable')
  const [reason, setReason] = useState('Shade / size exchange requested by clinic')
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({})

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])

  const selectedInvoice = activeInvoices.find((i) => i.id === invoiceId)

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedInvoice) return
    const cust = customerMap.get(selectedInvoice.customerId)

    const returnedItems = selectedInvoice.items
      .filter((it) => (returnQtyMap[it.id] || 0) > 0)
      .map((it) => {
        const q = Math.min(it.qty, returnQtyMap[it.id] || 0)
        const prod = productMap.get(it.productId)
        const calc = prod
          ? calculateLineItem(
              { id: `SR-${it.id}`, product: prod, qty: q, rate: it.rate, discountPercent: it.discountPercent },
              state.companySettings.stateCode,
              cust?.stateCode || '27'
            )
          : { ...it, qty: q }
        return { ...calc, resalable: condition === 'Resalable' }
      })

    if (returnedItems.length === 0) {
      notify('No Items Selected', 'Enter return quantity for at least one line item.', 'error')
      return
    }

    recordSalesReturn({
      originalInvoiceId: selectedInvoice.id,
      returnDate: toISODate(),
      reason,
      condition,
      items: returnedItems,
    })
    setOpen(false)
    setReturnQtyMap({})
  }

  const columns: ColumnDef<SalesReturn>[] = [
    { key: 'num', header: 'Return #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.returnNumber}</span> },
    { key: 'date', header: 'Return Date', render: (r) => formatDate(r.returnDate) },
    { key: 'inv', header: 'Original Invoice', render: (r) => <span className="font-mono">{r.originalInvoiceNumber}</span> },
    { key: 'cust', header: 'Customer', render: (r) => customerMap.get(r.customerId)?.name || '-' },
    { key: 'cond', header: 'Condition', render: (r) => <StatusBadge status={r.condition} /> },
    { key: 'cn', header: 'Credit Note #', render: (r) => <span className="font-mono text-blue-700">{r.creditNoteNumber}</span> },
    { key: 'amt', header: 'Total Credit', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.totalAmount)}</span> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales Returns"
        subtitle="Return dental products against invoices; only Resalable items restore inventory"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Record Sales Return
          </Button>
        }
      />

      <DataTable data={state.salesReturns} columns={columns} keyExtractor={(r) => r.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Record Sales Return & Issue Credit Note</DialogTitle>
            <DialogDescription>
              Resalable items automatically restore stock & log to Stock Ledger; Damaged/Expired items issue Credit Note without restoring salable stock.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="font-medium text-slate-700">Original GST Invoice</label>
                <Select
                  value={invoiceId}
                  onChange={(e) => {
                    setInvoiceId(e.target.value)
                    setReturnQtyMap({})
                  }}
                >
                  {activeInvoices.slice(0, 30).map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {customerMap.get(inv.customerId)?.name} ({formatINR(inv.grandTotal)})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Product Condition</label>
                <Select value={condition} onChange={(e) => setCondition(e.target.value as 'Resalable' | 'Damaged' | 'Expired')}>
                  <option value="Resalable">Resalable (Restore Inventory)</option>
                  <option value="Damaged">Damaged (Do Not Restore Stock)</option>
                  <option value="Expired">Expired (Do Not Restore Stock)</option>
                </Select>
              </div>
            </div>

            <div>
              <label className="font-medium text-slate-700">Return Reason</label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>

            {selectedInvoice && (
              <div className="overflow-x-auto rounded border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left">Product</th>
                      <th className="p-2 text-right">Billed Qty</th>
                      <th className="p-2 text-right">Rate</th>
                      <th className="p-2 text-right w-28">Return Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selectedInvoice.items.map((it) => (
                      <tr key={it.id}>
                        <td className="p-2">
                          <div className="font-medium">{it.productName}</div>
                          <div className="text-[10px] text-slate-500">{it.sku}</div>
                        </td>
                        <td className="p-2 text-right">{it.qty}</td>
                        <td className="p-2 text-right">{formatINR(it.rate)}</td>
                        <td className="p-2 text-right">
                          <Input
                            type="number"
                            min={0}
                            max={it.qty}
                            value={returnQtyMap[it.id] || 0}
                            onChange={(e) =>
                              setReturnQtyMap((prev) => ({
                                ...prev,
                                [it.id]: Math.min(it.qty, Math.max(0, Number(e.target.value))),
                              }))
                            }
                            className="h-8 text-right"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Confirm Return & Create Credit Note</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
