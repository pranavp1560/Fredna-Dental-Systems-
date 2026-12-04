import React, { useMemo, useState } from 'react'
import { IndianRupee, Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateLineItem, round2 } from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import type { LineItemBase, PaymentMode, PurchaseInvoice } from '@/types/erp'

export function PurchaseInvoicesPage() {
  const { state, createPurchaseInvoice, recordSupplierPayment } = useERP()
  const [open, setOpen] = useState(false)
  const [payBill, setPayBill] = useState<PurchaseInvoice | null>(null)
  const [payAmount, setPayAmount] = useState(0)
  const [payMode, setPayMode] = useState<PaymentMode>('Bank Transfer')

  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '')
  const [supInvNo, setSupInvNo] = useState(`SUP-INV-${Date.now().toString().slice(-4)}`)
  const [billDate, setBillDate] = useState(toISODate())
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const p = state.products[0]
    const s = state.suppliers[0]
    return p && s
      ? [
          calculateLineItem(
            { id: 'PBI-1', product: p, qty: 10, rate: p.purchasePrice },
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
    createPurchaseInvoice({
      supplierId,
      supplierInvoiceNumber: supInvNo,
      billDate,
      dueDate: addDaysISO(billDate, 30),
      items,
    })
    setOpen(false)
  }

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payBill || payAmount <= 0) return
    recordSupplierPayment({
      supplierId: payBill.supplierId,
      date: toISODate(),
      paymentMode: payMode,
      accountName: 'HDFC Bank Current A/C',
      amountPaid: payAmount,
      allocations: [{ purchaseInvoiceId: payBill.id, billNumber: payBill.billNumber, allocatedAmount: payAmount }],
      transactionRef: `NEFT-${Date.now().toString().slice(-6)}`,
      remarks: `Payment for ${payBill.billNumber}`,
    })
    setPayBill(null)
  }

  const columns: ColumnDef<PurchaseInvoice>[] = [
    { key: 'bill', header: 'Bill #', render: (p) => <span className="font-mono font-semibold text-navy-900">{p.billNumber}</span> },
    { key: 'sinv', header: 'Supplier Inv #', render: (p) => <span className="font-mono">{p.supplierInvoiceNumber}</span> },
    { key: 'date', header: 'Bill Date', render: (p) => formatDate(p.billDate) },
    { key: 'sup', header: 'Supplier', render: (p) => supplierMap.get(p.supplierId)?.name || '-' },
    { key: 'taxable', header: 'Taxable', align: 'right', render: (p) => formatINR(p.taxableAmount) },
    { key: 'gst', header: 'GST (ITC)', align: 'right', render: (p) => formatINR(p.cgstTotal + p.sgstTotal + p.igstTotal) },
    { key: 'tot', header: 'Grand Total', align: 'right', render: (p) => <span className="font-semibold">{formatINR(p.grandTotal)}</span> },
    { key: 'bal', header: 'Payable', align: 'right', render: (p) => formatINR(round2(p.grandTotal - p.paidAmount)) },
    { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'act',
      header: 'Pay',
      align: 'right',
      render: (p) =>
        p.grandTotal - p.paidAmount > 0.5 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPayBill(p)
              setPayAmount(round2(p.grandTotal - p.paidAmount))
            }}
          >
            <IndianRupee className="h-3.5 w-3.5" /> Pay
          </Button>
        ) : (
          <span className="text-[11px] text-emerald-700">Settled</span>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchase Invoices"
        subtitle="Record supplier GST bills, track Input Tax Credit (ITC), and settle payables"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Purchase Invoice
          </Button>
        }
      />

      <DataTable data={state.purchaseInvoices} columns={columns} keyExtractor={(p) => p.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Record Purchase Invoice</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium">Supplier</label>
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  {state.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium">Supplier Invoice #</label>
                <Input value={supInvNo} onChange={(e) => setSupInvNo(e.target.value)} required />
              </div>
              <div>
                <label className="text-xs font-medium">Bill Date</label>
                <Input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
              </div>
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
              <Button type="submit" variant="accent">Save Purchase Bill</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(payBill)} onOpenChange={(o) => !o && setPayBill(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pay Supplier Bill — {payBill?.billNumber}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePaySubmit} className="space-y-3">
            <div>
              <label className="text-xs font-medium">Amount (₹)</label>
              <Input type="number" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} />
            </div>
            <div>
              <label className="text-xs font-medium">Payment Mode</label>
              <Select value={payMode} onChange={(e) => setPayMode(e.target.value as PaymentMode)}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPayBill(null)}>Cancel</Button>
              <Button type="submit" variant="success">Post Supplier Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
