import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileDown, IndianRupee, Plus, Printer, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateLineItem, getInvoiceOutstanding, getInvoiceStatusComputed } from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { downloadInvoicePDF } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import { InvoicePrintView } from '@/components/sales/InvoicePrintView'
import type { LineItemBase, PaymentMode, SalesInvoice } from '@/types/erp'

export function InvoiceBillingPage() {
  const { state, createSalesInvoice, recordCustomerReceipt, notify } = useERP()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [createOpen, setCreateOpen] = useState(false)
  const [viewingInvoice, setViewingInvoice] = useState<SalesInvoice | null>(null)
  const [paymentModalInv, setPaymentModalInv] = useState<SalesInvoice | null>(null)

  // Quick Payment state
  const [payAmount, setPayAmount] = useState(0)
  const [payMode, setPayMode] = useState<PaymentMode>('UPI')
  const [payRef, setPayRef] = useState('')

  // Create Invoice state
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [invoiceDate, setInvoiceDate] = useState(toISODate())
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const p = state.products[0]
    const c = state.customers[0]
    return p && c
      ? [calculateLineItem({ id: 'INV-L1', product: p, qty: 2 }, state.companySettings.stateCode, c.stateCode)]
      : []
  })

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true)
      setSearchParams({}, { replace: true })
    }
    const viewId = searchParams.get('view')
    if (viewId) {
      const found = state.salesInvoices.find((i) => i.id === viewId)
      if (found) setViewingInvoice(found)
    }
  }, [searchParams, setSearchParams, state.salesInvoices])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const selectedCustomer = customerMap.get(customerId)

  const handleCustomerChange = (cid: string) => {
    setCustomerId(cid)
    const c = customerMap.get(cid)
    if (!c) return
    const prodMap = new Map(state.products.map((p) => [p.id, p]))
    setItems((prev) =>
      prev.map((it) => {
        const prod = prodMap.get(it.productId)
        return prod
          ? calculateLineItem(
              { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: it.discountPercent },
              state.companySettings.stateCode,
              c.stateCode
            )
          : it
      })
    )
  }

  const handleSaveInvoice = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomer || items.length === 0) {
      notify('Incomplete Invoice', 'Select a customer and add at least one product.', 'error')
      return
    }
    const created = createSalesInvoice({
      customerId: selectedCustomer.id,
      invoiceDate,
      dueDate: addDaysISO(invoiceDate, selectedCustomer.creditDays),
      paymentTerms: `Net ${selectedCustomer.creditDays} Days`,
      placeOfSupply: selectedCustomer.state,
      placeOfSupplyCode: selectedCustomer.stateCode,
      salesperson: selectedCustomer.salesperson || 'Rohan Deshpande',
      items,
      deductStock: true,
    })
    setCreateOpen(false)
    setViewingInvoice(created)
  }

  const liveViewing = viewingInvoice
    ? state.salesInvoices.find((i) => i.id === viewingInvoice.id) || viewingInvoice
    : null

  const normalizedStatus = (inv: SalesInvoice) => {
    const s = getInvoiceStatusComputed(inv)
    return s === 'Overdue' ? 'Unpaid' : s
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.salesInvoices.filter((inv) => {
      if (inv.status === 'Cancelled') return false
      const st = getInvoiceStatusComputed(inv)
      if (statusFilter === 'Paid' && st !== 'Paid') return false
      if (statusFilter === 'Partially Paid' && st !== 'Partially Paid') return false
      if (statusFilter === 'Unpaid' && st !== 'Unpaid' && st !== 'Overdue') return false
      if (!q) return true
      const cname = customerMap.get(inv.customerId)?.name.toLowerCase() || ''
      return inv.invoiceNumber.toLowerCase().includes(q) || cname.includes(q)
    })
  }, [state.salesInvoices, customerMap, search, statusFilter])

  const openPaymentModal = (inv: SalesInvoice) => {
    setPaymentModalInv(inv)
    setPayAmount(getInvoiceOutstanding(inv))
    setPayRef(`UTR${Date.now().toString().slice(-6)}`)
  }

  const handleQuickPayment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!paymentModalInv || payAmount <= 0) return
    recordCustomerReceipt({
      customerId: paymentModalInv.customerId,
      date: toISODate(),
      paymentMode: payMode,
      accountName: payMode === 'Cash' ? 'Petty Cash Account' : 'HDFC Bank Current A/C',
      amountReceived: payAmount,
      allocations: [
        {
          invoiceId: paymentModalInv.id,
          invoiceNumber: paymentModalInv.invoiceNumber,
          allocatedAmount: Math.min(payAmount, getInvoiceOutstanding(paymentModalInv)),
        },
      ],
      transactionRef: payRef || 'DEMO-REF',
      remarks: `Payment for ${paymentModalInv.invoiceNumber}`,
    })
    setPaymentModalInv(null)
  }

  const columns: ColumnDef<SalesInvoice>[] = [
    {
      key: 'num',
      header: 'Invoice #',
      sortValue: (i) => i.invoiceNumber,
      render: (i) => <span className="font-mono font-semibold text-navy-900">{i.invoiceNumber}</span>,
    },
    { key: 'date', header: 'Date', sortValue: (i) => i.invoiceDate, render: (i) => formatDate(i.invoiceDate) },
    {
      key: 'cust',
      header: 'Customer & GSTIN',
      sortValue: (i) => customerMap.get(i.customerId)?.name || '',
      render: (i) => {
        const c = customerMap.get(i.customerId)
        return (
          <div>
            <div className="font-medium text-slate-900">{c?.name}</div>
            <div className="text-[11px] font-mono text-slate-500">{c?.gstin || 'Unregistered'}</div>
          </div>
        )
      },
    },
    {
      key: 'items',
      header: 'Items',
      align: 'center',
      sortValue: (i) => i.items.length,
      render: (i) => <span className="text-xs font-medium text-slate-700">{i.items.length} SKUs</span>,
    },
    {
      key: 'gst',
      header: 'GST',
      align: 'right',
      render: (i) => formatINR(i.cgstTotal + i.sgstTotal + i.igstTotal),
    },
    {
      key: 'total',
      header: 'Grand Total',
      align: 'right',
      sortValue: (i) => i.grandTotal,
      render: (i) => <span className="font-semibold">{formatINR(i.grandTotal)}</span>,
    },
    {
      key: 'bal',
      header: 'Balance Due',
      align: 'right',
      sortValue: (i) => getInvoiceOutstanding(i),
      render: (i) => {
        const bal = getInvoiceOutstanding(i)
        return (
          <span className={bal > 0 ? 'font-semibold text-red-600' : 'text-emerald-700'}>
            {formatINR(bal)}
          </span>
        )
      },
    },
    {
      key: 'status',
      header: 'Payment Status',
      render: (i) => <StatusBadge status={normalizedStatus(i)} />,
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (i) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => setViewingInvoice(i)}>
            <Printer className="h-3.5 w-3.5" /> Preview / Print
          </Button>
          {getInvoiceOutstanding(i) > 0 && (
            <Button size="sm" variant="success" onClick={() => openPaymentModal(i)}>
              <IndianRupee className="h-3.5 w-3.5" /> Pay
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <>
      {liveViewing && (
        <div className="hidden print-only">
          <InvoicePrintView
            invoice={liveViewing}
            customer={customerMap.get(liveViewing.customerId)}
            company={state.companySettings}
            format="a4"
          />
        </div>
      )}

      <div className="space-y-4 no-print">
        <PageHeader
          title="Invoice & Billing (GST)"
          subtitle="Generate GST tax invoices with automatic discounts, CGST/SGST/IGST calculation, A4 printing & PDF download"
          actions={
            <Button variant="accent" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Create GST Invoice
            </Button>
          }
        />

        <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or customer..."
              className="pl-8"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
            <option value="ALL">All Payment Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Unpaid">Unpaid</option>
          </Select>
        </div>

        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(i) => i.id}
          onRowClick={(i) => setViewingInvoice(i)}
        />
      </div>

      {/* Create GST Invoice Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Create GST Tax Invoice</DialogTitle>
            <DialogDescription>Auto-calculates line discounts, CGST/SGST or IGST, and Grand Total.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveInvoice} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Customer *</label>
                <Select value={customerId} onChange={(e) => handleCustomerChange(e.target.value)}>
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.gstin || 'Unregistered'})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Invoice Date</label>
                <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
            </div>

            <LineItemsEditor
              products={state.products}
              items={items}
              onChange={setItems}
              companyStateCode={state.companySettings.stateCode}
              partyStateCode={selectedCustomer?.stateCode || '27'}
            />

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Generate & Preview Invoice</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* A4 Invoice Preview, Print & PDF Modal */}
      <Dialog open={Boolean(liveViewing)} onOpenChange={(o) => !o && setViewingInvoice(null)}>
        <DialogContent className="max-w-5xl bg-slate-100">
          {liveViewing && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-3">
                <div className="text-xs">
                  <strong className="text-navy-900">{liveViewing.invoiceNumber}</strong> • {liveViewing.items.length} Items • A4 Print Layout • Status:{' '}
                  <StatusBadge status={normalizedStatus(liveViewing)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="accent" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" /> Print A4 Invoice
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      downloadInvoicePDF(liveViewing, customerMap.get(liveViewing.customerId), state.companySettings)
                      notify('PDF Downloaded', `${liveViewing.invoiceNumber}.pdf saved.`)
                    }}
                  >
                    <FileDown className="h-3.5 w-3.5" /> Download PDF
                  </Button>
                  {getInvoiceOutstanding(liveViewing) > 0 && (
                    <Button size="sm" variant="success" onClick={() => openPaymentModal(liveViewing)}>
                      <IndianRupee className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                  )}
                </div>
              </div>

              <InvoicePrintView
                invoice={liveViewing}
                customer={customerMap.get(liveViewing.customerId)}
                company={state.companySettings}
                format="a4"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Modal */}
      <Dialog open={Boolean(paymentModalInv)} onOpenChange={(o) => !o && setPaymentModalInv(null)}>
        <DialogContent className="max-w-md">
          {paymentModalInv && (
            <>
              <DialogHeader>
                <DialogTitle>Record Payment — {paymentModalInv.invoiceNumber}</DialogTitle>
                <DialogDescription>
                  Outstanding Balance: {formatINR(getInvoiceOutstanding(paymentModalInv))}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleQuickPayment} className="space-y-3 text-xs">
                <div>
                  <label className="font-medium text-slate-700">Amount Received (₹)</label>
                  <Input
                    type="number"
                    min={1}
                    max={getInvoiceOutstanding(paymentModalInv)}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Payment Mode</label>
                  <Select value={payMode} onChange={(e) => setPayMode(e.target.value as PaymentMode)}>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cheque">Cheque</option>
                  </Select>
                </div>
                <div>
                  <label className="font-medium text-slate-700">Reference / Cheque #</label>
                  <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setPaymentModalInv(null)}>Cancel</Button>
                  <Button type="submit" variant="success">Save Payment</Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
