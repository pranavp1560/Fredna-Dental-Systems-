import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { round2 } from '@/lib/erp-engine'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { PaymentMode, SupplierPaymentEntry } from '@/types/erp'

export function PaymentEntryPage() {
  const { state, recordSupplierPayment } = useERP()
  const [open, setOpen] = useState(false)
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '')
  const [amount, setAmount] = useState(0)
  const [mode, setMode] = useState<PaymentMode>('Bank Transfer')
  const [txRef, setTxRef] = useState(`NEFT-${Date.now().toString().slice(-6)}`)

  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])

  const openBills = useMemo(
    () => state.purchaseInvoices.filter((p) => p.supplierId === supplierId && p.grandTotal - p.paidAmount > 0.5),
    [state.purchaseInvoices, supplierId]
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (amount <= 0) return
    let rem = amount
    const allocs: SupplierPaymentEntry['allocations'] = []
    for (const b of openBills) {
      if (rem <= 0) break
      const due = round2(b.grandTotal - b.paidAmount)
      const take = round2(Math.min(due, rem))
      allocs.push({ purchaseInvoiceId: b.id, billNumber: b.billNumber, allocatedAmount: take })
      rem = round2(rem - take)
    }

    recordSupplierPayment({
      supplierId,
      date: toISODate(),
      paymentMode: mode,
      accountName: mode === 'Cash' ? 'Petty Cash Account' : 'HDFC Bank Current A/C',
      amountPaid: amount,
      allocations: allocs,
      transactionRef: txRef,
      remarks: 'Supplier bill payment',
    })
    setOpen(false)
  }

  const columns: ColumnDef<SupplierPaymentEntry>[] = [
    { key: 'v', header: 'Payment #', render: (p) => <span className="font-mono font-semibold text-navy-900">{p.voucherNumber}</span> },
    { key: 'd', header: 'Date', render: (p) => formatDate(p.date) },
    { key: 's', header: 'Supplier', render: (p) => supplierMap.get(p.supplierId)?.name || '-' },
    { key: 'm', header: 'Mode', render: (p) => p.paymentMode },
    { key: 'r', header: 'Ref #', render: (p) => <span className="font-mono">{p.transactionRef}</span> },
    { key: 'a', header: 'Amount Paid', align: 'right', render: (p) => <span className="font-semibold text-red-700">{formatINR(p.amountPaid)}</span> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Supplier Payment Entry"
        subtitle="Record vendor payments against purchase bills & update supplier ledgers"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Record Supplier Payment
          </Button>
        }
      />

      <DataTable data={state.supplierPayments} columns={columns} keyExtractor={(p) => p.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Payment to Supplier</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-medium">Supplier</label>
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium">Amount Paid (₹)</label>
              <Input type="number" min={1} value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium">Payment Mode</label>
                <Select value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium">Reference</label>
                <Input value={txRef} onChange={(e) => setTxRef(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Post Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
