import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Ban,
  Copy,
  Download,
  FileDown,
  IndianRupee,
  Plus,
  Printer,
  Search,
  Share2,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import {
  calculateLineItem,
  getInvoiceOutstanding,
  getInvoiceStatusComputed,
} from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { downloadInvoicePDF, exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import { InvoicePrintView } from '@/components/sales/InvoicePrintView'
import type { LineItemBase, PaymentMode, SalesInvoice } from '@/types/erp'

export function SalesInvoicesPage() {
  const {
    state,
    createSalesInvoice,
    duplicateSalesInvoice,
    cancelSalesInvoice,
    recordCustomerReceipt,
    notify,
  } = useERP()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [createOpen, setCreateOpen] = useState(false)
  const [viewingInvoice, setViewingInvoice] = useState<SalesInvoice | null>(null)
  const [printFormat, setPrintFormat] = useState<'a4' | 'thermal'>('a4')
  const [shareOpen, setShareOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<SalesInvoice | null>(null)
  const [paymentModalInv, setPaymentModalInv] = useState<SalesInvoice | null>(null)

  // Quick Payment state
  const [payAmount, setPayAmount] = useState(0)
  const [payMode, setPayMode] = useState<PaymentMode>('UPI')
  const [payRef, setPayRef] = useState('')

  // Create Invoice Form State
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [invoiceDate, setInvoiceDate] = useState(toISODate())
  const [dueDate, setDueDate] = useState(addDaysISO(toISODate(), 30))
  const [orderRef, setOrderRef] = useState('')
  const [dispatchRef, setDispatchRef] = useState('')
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
    setDueDate(addDaysISO(invoiceDate, c.creditDays))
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
      notify('Incomplete Invoice', 'Select a customer and add at least one item.', 'error')
      return
    }
    const created = createSalesInvoice({
      customerId: selectedCustomer.id,
      invoiceDate,
      dueDate,
      paymentTerms: `Net ${selectedCustomer.creditDays} Days`,
      placeOfSupply: selectedCustomer.state,
      placeOfSupplyCode: selectedCustomer.stateCode,
      salesperson: selectedCustomer.salesperson || 'Rohan Deshpande',
      orderReference: orderRef || undefined,
      dispatchReference: dispatchRef || undefined,
      items,
      deductStock: true,
    })
    setCreateOpen(false)
    setViewingInvoice(created)
  }

  const liveViewing = viewingInvoice
    ? state.salesInvoices.find((i) => i.id === viewingInvoice.id) || viewingInvoice
    : null

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.salesInvoices.filter((inv) => {
      const st = getInvoiceStatusComputed(inv)
      if (statusFilter !== 'ALL' && st !== statusFilter) return false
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
      header: 'Customer & Place of Supply',
      sortValue: (i) => customerMap.get(i.customerId)?.name || '',
      render: (i) => (
        <div>
          <div className="font-medium text-slate-900">{customerMap.get(i.customerId)?.name}</div>
          <div className="text-[11px] text-slate-500">
            {i.placeOfSupply} ({i.igstTotal > 0 ? 'IGST' : 'CGST+SGST'})
          </div>
        </div>
      ),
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
      header: 'Outstanding',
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
      header: 'Status',
      render: (i) => <StatusBadge status={getInvoiceStatusComputed(i)} />,
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (i) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => setViewingInvoice(i)}>
            <Printer className="h-3.5 w-3.5" /> View / Print
          </Button>
          {getInvoiceOutstanding(i) > 0 && i.status !== 'Cancelled' && (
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
      {/* Dedicated Print-Only Output when an invoice is open */}
      {liveViewing && (
        <div className="hidden print-only">
          <InvoicePrintView
            invoice={liveViewing}
            customer={customerMap.get(liveViewing.customerId)}
            company={state.companySettings}
            format={printFormat}
          />
        </div>
      )}

      <div className="space-y-4 no-print">
        <PageHeader
          title="GST Sales Invoices"
          subtitle="Auto-calculated CGST/SGST/IGST invoicing with A4 & Thermal print, PDF export, and payment tracking"
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToExcel(
                    filtered.map((i) => ({
                      'Invoice Number': i.invoiceNumber,
                      Date: i.invoiceDate,
                      DueDate: i.dueDate,
                      Customer: customerMap.get(i.customerId)?.name,
                      GSTIN: customerMap.get(i.customerId)?.gstin,
                      Taxable: i.taxableAmount,
                      CGST: i.cgstTotal,
                      SGST: i.sgstTotal,
                      IGST: i.igstTotal,
                      'Grand Total': i.grandTotal,
                      Paid: i.paidAmount,
                      Outstanding: getInvoiceOutstanding(i),
                      Status: getInvoiceStatusComputed(i),
                    })),
                    'fredna-sales-invoices',
                    'Invoices'
                  )
                  notify('Excel Exported', 'Sales invoices exported.')
                }}
              >
                <Download className="h-3.5 w-3.5" /> Export Excel
              </Button>
              <Button variant="accent" size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Create GST Invoice
              </Button>
            </>
          }
        />

        <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice # or customer..." className="pl-8" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
            <option value="ALL">All Statuses ({state.salesInvoices.length})</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Overdue">Overdue</option>
            <option value="Cancelled">Cancelled</option>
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
            <DialogDescription>
              Invoice number is auto-generated. Intra-state (MH) applies CGST+SGST; inter-state applies IGST automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveInvoice} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Customer *</label>
                <Select value={customerId} onChange={(e) => handleCustomerChange(e.target.value)}>
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.state})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Invoice Date</label>
                <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Due Date</label>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div>
                <label className="font-medium text-slate-700">Place of Supply</label>
                <Input value={selectedCustomer ? `${selectedCustomer.state} (${selectedCustomer.stateCode})` : ''} readOnly />
              </div>
              <div>
                <label className="font-medium text-slate-700">Order Reference (Optional)</label>
                <Input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} placeholder="SO-26-..." />
              </div>
              <div>
                <label className="font-medium text-slate-700">Dispatch Ref (Optional)</label>
                <Input value={dispatchRef} onChange={(e) => setDispatchRef(e.target.value)} placeholder="DC-26-..." />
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
              <Button type="submit" variant="accent">Save & Preview Invoice</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Preview / Print / PDF / Actions Modal */}
      <Dialog open={Boolean(liveViewing)} onOpenChange={(o) => !o && setViewingInvoice(null)}>
        <DialogContent className="max-w-5xl bg-slate-100">
          {liveViewing && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700">Format:</span>
                  <Button
                    size="sm"
                    variant={printFormat === 'a4' ? 'default' : 'outline'}
                    onClick={() => setPrintFormat('a4')}
                  >
                    Standard GST Tax Invoice (A4)
                  </Button>
                  <Button
                    size="sm"
                    variant={printFormat === 'thermal' ? 'default' : 'outline'}
                    onClick={() => setPrintFormat('thermal')}
                  >
                    Compact Thermal (80mm)
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" variant="accent" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" /> Print Invoice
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
                  {getInvoiceOutstanding(liveViewing) > 0 && liveViewing.status !== 'Cancelled' && (
                    <Button size="sm" variant="success" onClick={() => openPaymentModal(liveViewing)}>
                      <IndianRupee className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setShareOpen(true)}>
                    <Share2 className="h-3.5 w-3.5" /> Share
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const dup = duplicateSalesInvoice(liveViewing.id)
                      if (dup) setViewingInvoice(dup)
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </Button>
                  {liveViewing.status !== 'Cancelled' && (
                    <Button size="sm" variant="destructive" onClick={() => setCancelTarget(liveViewing)}>
                      <Ban className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  )}
                </div>
              </div>

              <InvoicePrintView
                invoice={liveViewing}
                customer={customerMap.get(liveViewing.customerId)}
                company={state.companySettings}
                format={printFormat}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Quick Payment Modal */}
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
              <form onSubmit={handleQuickPayment} className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Amount Received (₹)</label>
                  <Input
                    type="number"
                    min={1}
                    max={getInvoiceOutstanding(paymentModalInv)}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Payment Mode</label>
                  <Select value={payMode} onChange={(e) => setPayMode(e.target.value as PaymentMode)}>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Transaction Reference</label>
                  <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setPaymentModalInv(null)}>Cancel</Button>
                  <Button type="submit" variant="success">Save Payment & Update Ledger</Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Simulated Share Dialog */}
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Share Invoice (Simulated Demo Action)</DialogTitle>
            <DialogDescription>
              Demo preview of WhatsApp & Email dispatch for {liveViewing?.invoiceNumber}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="rounded border bg-slate-50 p-3 text-slate-600">
              Recipient: <strong>{liveViewing && customerMap.get(liveViewing.customerId)?.email}</strong>
              <br />
              Amount: <strong>{liveViewing && formatINR(liveViewing.grandTotal)}</strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="success"
                onClick={() => {
                  setShareOpen(false)
                  notify('Simulated WhatsApp Sent', `Invoice link queued for ${liveViewing?.invoiceNumber} (Demo).`, 'info')
                }}
              >
                Simulate WhatsApp Send
              </Button>
              <Button
                size="sm"
                variant="accent"
                onClick={() => {
                  setShareOpen(false)
                  notify('Simulated Email Sent', `PDF Tax Invoice emailed to customer (Demo).`, 'info')
                }}
              >
                Simulate Email PDF
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Invoice Cancellation</DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel invoice {cancelTarget?.invoiceNumber}? This action marks the invoice as Cancelled in the register.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep Invoice</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (cancelTarget) cancelSalesInvoice(cancelTarget.id)
                setCancelTarget(null)
              }}
            >
              Confirm Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
