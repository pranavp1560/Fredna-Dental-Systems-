import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getInvoiceOutstanding, round2 } from '@/lib/erp-engine'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { PaymentAllocation, PaymentMode, ReceiptEntry } from '@/types/erp'

export function ReceiptEntryPage() {
  const { state, recordCustomerReceipt, notify } = useERP()
  const [searchParams] = useSearchParams()

  const [open, setOpen] = useState(false)
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [date, setDate] = useState(toISODate())
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Bank Transfer')
  const [accountName, setAccountName] = useState('HDFC Bank Current A/C')
  const [amountReceived, setAmountReceived] = useState(0)
  const [txRef, setTxRef] = useState(`UTR${Date.now().toString().slice(-6)}`)
  const [remarks, setRemarks] = useState('')
  const [allocMap, setAllocMap] = useState<Record<string, number>>({})

  useEffect(() => {
    const qCust = searchParams.get('customer')
    if (qCust) {
      setCustomerId(qCust)
      setOpen(true)
    }
  }, [searchParams])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const openInvoices = useMemo(
    () =>
      state.salesInvoices
        .filter((i) => i.customerId === customerId && i.status !== 'Cancelled' && getInvoiceOutstanding(i) > 0)
        .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate)),
    [state.salesInvoices, customerId]
  )

  const allocatedTotal = useMemo(
    () => round2(Object.values(allocMap).reduce((s, v) => s + (v || 0), 0)),
    [allocMap]
  )
  const unallocatedBalance = Math.max(0, round2(amountReceived - allocatedTotal))

  const autoAllocateFIFO = (amt: number) => {
    let rem = amt
    const next: Record<string, number> = {}
    for (const inv of openInvoices) {
      if (rem <= 0) break
      const due = getInvoiceOutstanding(inv)
      const take = round2(Math.min(due, rem))
      next[inv.id] = take
      rem = round2(rem - take)
    }
    setAllocMap(next)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (amountReceived <= 0) {
      notify('Invalid Amount', 'Amount received must be greater than zero.', 'error')
      return
    }
    if (allocatedTotal > amountReceived + 0.01) {
      notify('Over-Allocated', 'Allocated invoice amounts cannot exceed Amount Received.', 'error')
      return
    }

    const allocations: PaymentAllocation[] = openInvoices
      .filter((inv) => (allocMap[inv.id] || 0) > 0)
      .map((inv) => ({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        allocatedAmount: allocMap[inv.id],
      }))

    recordCustomerReceipt({
      customerId,
      date,
      paymentMode,
      accountName,
      amountReceived,
      allocations,
      transactionRef: txRef,
      remarks,
    })
    setOpen(false)
    setAllocMap({})
    setAmountReceived(0)
  }

  const columns: ColumnDef<ReceiptEntry>[] = [
    { key: 'num', header: 'Receipt #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.receiptNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    { key: 'cust', header: 'Customer', render: (r) => customerMap.get(r.customerId)?.name || '-' },
    { key: 'mode', header: 'Mode', render: (r) => `${r.paymentMode} (${r.accountName})` },
    { key: 'ref', header: 'Reference', render: (r) => <span className="font-mono">{r.transactionRef}</span> },
    {
      key: 'alloc',
      header: 'Allocated Invoices',
      render: (r) =>
        r.allocations.length > 0
          ? r.allocations.map((a) => a.invoiceNumber).join(', ')
          : 'Advance / On-Account',
    },
    { key: 'amt', header: 'Amount', align: 'right', render: (r) => <span className="font-semibold text-emerald-700">{formatINR(r.amountReceived)}</span> },
    { key: 'unalloc', header: 'Unallocated', align: 'right', render: (r) => formatINR(r.unallocatedAmount) },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Receipt Entry & Register"
        subtitle="Record full, partial, advance & multi-invoice customer receipts — automatically updates invoices & ledgers"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(
                  state.receipts.map((r) => ({
                    'Receipt #': r.receiptNumber,
                    Date: r.date,
                    Customer: customerMap.get(r.customerId)?.name,
                    Mode: r.paymentMode,
                    Account: r.accountName,
                    'Amount Received': r.amountReceived,
                    Unallocated: r.unallocatedAmount,
                    Reference: r.transactionRef,
                  })),
                  'fredna-receipt-register',
                  'Receipts'
                )
                notify('Exported', 'Receipt register downloaded.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button
              variant="accent"
              size="sm"
              onClick={() => {
                setAllocMap({})
                setAmountReceived(0)
                setOpen(true)
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Record Receipt
            </Button>
          </>
        }
      />

      <DataTable data={state.receipts} columns={columns} keyExtractor={(r) => r.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Record Customer Receipt</DialogTitle>
            <DialogDescription>
              Allocate payment across multiple open invoices or leave unallocated as an advance receipt.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="font-medium text-slate-700">Customer *</label>
                <Select
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value)
                    setAllocMap({})
                  }}
                >
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Receipt Date</label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div>
                <label className="font-medium text-slate-700">Payment Mode</label>
                <Select
                  value={paymentMode}
                  onChange={(e) => {
                    const m = e.target.value as PaymentMode
                    setPaymentMode(m)
                    setAccountName(m === 'Cash' ? 'Petty Cash Account' : 'HDFC Bank Current A/C')
                  }}
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Bank / Cash Account</label>
                <Select value={accountName} onChange={(e) => setAccountName(e.target.value)}>
                  <option value="HDFC Bank Current A/C">HDFC Bank Current A/C</option>
                  <option value="ICICI Bank Collection A/C">ICICI Bank Collection A/C</option>
                  <option value="Petty Cash Account">Petty Cash Account</option>
                </Select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Amount Received (₹) *</label>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    min={1}
                    value={amountReceived || ''}
                    onChange={(e) => setAmountReceived(Number(e.target.value))}
                    required
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => autoAllocateFIFO(amountReceived)}>
                    Auto-Fill
                  </Button>
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-700">Transaction Reference</label>
                <Input value={txRef} onChange={(e) => setTxRef(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium text-slate-700">Remarks</label>
                <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="NEFT / UPI / Cheque note..." />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200">
              <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                <span>Open Invoices for Allocation ({openInvoices.length})</span>
                <div className="flex gap-4">
                  <span>Allocated: <strong>{formatINR(allocatedTotal)}</strong></span>
                  <span>Unallocated (Advance): <strong className="text-blue-700">{formatINR(unallocatedBalance)}</strong></span>
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="border-b bg-white text-slate-500">
                    <tr>
                      <th className="p-2 text-left">Invoice #</th>
                      <th className="p-2 text-left">Date</th>
                      <th className="p-2 text-right">Total</th>
                      <th className="p-2 text-right">Balance Due</th>
                      <th className="p-2 text-right w-32">Allocate (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {openInvoices.map((inv) => {
                      const due = getInvoiceOutstanding(inv)
                      return (
                        <tr key={inv.id}>
                          <td className="p-2 font-mono font-semibold">{inv.invoiceNumber}</td>
                          <td className="p-2">{formatDate(inv.invoiceDate)}</td>
                          <td className="p-2 text-right">{formatINR(inv.grandTotal)}</td>
                          <td className="p-2 text-right font-semibold text-red-600">{formatINR(due)}</td>
                          <td className="p-2 text-right">
                            <Input
                              type="number"
                              min={0}
                              max={due}
                              value={allocMap[inv.id] || ''}
                              onChange={(e) =>
                                setAllocMap((prev) => ({
                                  ...prev,
                                  [inv.id]: Math.min(due, Math.max(0, Number(e.target.value))),
                                }))
                              }
                              className="h-7 text-right"
                            />
                          </td>
                        </tr>
                      )
                    })}
                    {openInvoices.length === 0 && (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-slate-400">
                          No unpaid invoices — full amount will be saved as Advance Receipt.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="success">Save Receipt & Update Ledger</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
