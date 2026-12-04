import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { PurchaseReturn } from '@/types/erp'

export function PurchaseReturnsPage() {
  const { state, recordPurchaseReturn } = useERP()
  const [open, setOpen] = useState(false)
  const [piId, setPiId] = useState(state.purchaseInvoices[0]?.id || '')
  const [reason, setReason] = useState('Damaged or near-expiry batch returned to supplier')

  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s.name])), [state.suppliers])

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    const pi = state.purchaseInvoices.find((p) => p.id === piId)
    if (!pi) return
    const firstItem = pi.items[0]
    recordPurchaseReturn({
      purchaseInvoiceId: pi.id,
      date: toISODate(),
      reason,
      items: firstItem ? [{ ...firstItem, qty: 1 }] : [],
    })
    setOpen(false)
  }

  const columns: ColumnDef<PurchaseReturn>[] = [
    { key: 'dn', header: 'Debit Note #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.debitNoteNumber}</span> },
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'sup', header: 'Supplier', render: (r) => supplierMap.get(r.supplierId) || '-' },
    { key: 'ref', header: 'Supplier Inv #', render: (r) => <span className="font-mono">{r.supplierInvoiceNumber}</span> },
    { key: 'reason', header: 'Reason', render: (r) => r.reason },
    { key: 'tot', header: 'Debit Total', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.totalAmount)}</span> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchase Returns (Debit Notes)"
        subtitle="Return defective or short-expiry stock to dental suppliers"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Record Purchase Return
          </Button>
        }
      />

      <DataTable data={state.purchaseReturns} columns={columns} keyExtractor={(r) => r.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Purchase Return</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="text-xs font-medium">Purchase Invoice</label>
              <Select value={piId} onChange={(e) => setPiId(e.target.value)}>
                {state.purchaseInvoices.map((pi) => (
                  <option key={pi.id} value={pi.id}>
                    {pi.billNumber} — {supplierMap.get(pi.supplierId)} ({formatINR(pi.grandTotal)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium">Reason</label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Issue Debit Note</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
