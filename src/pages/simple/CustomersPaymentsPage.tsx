import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Edit3, Eye, IndianRupee, Plus, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getCustomerOutstanding, getInvoiceOutstanding, round2 } from '@/lib/erp-engine'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Customer, CustomerType, PaymentAllocation, PaymentMode, ReceiptEntry } from '@/types/erp'

const CUSTOMER_TYPES: CustomerType[] = ['Dental Clinic', 'Dentist', 'Hospital', 'Dealer', 'Distributor', 'Retail Customer']

export function CustomersPaymentsPage() {
  const { state, addCustomer, updateCustomer, recordCustomerReceipt, notify } = useERP()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'customers' | 'payments'>('customers')

  // Add/Edit Customer Modal
  const [custOpen, setCustOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState<Omit<Customer, 'id'>>({
    code: '',
    name: '',
    type: 'Dental Clinic',
    gstin: '',
    contactPerson: '',
    phone: '',
    email: '',
    billingAddress: '',
    shippingAddress: '',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 500000,
    creditDays: 30,
    openingBalance: 0,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  })

  // Record Payment Modal
  const [payOpen, setPayOpen] = useState(false)
  const [payCustomerId, setPayCustomerId] = useState(state.customers[0]?.id || '')
  const [payMode, setPayMode] = useState<PaymentMode>('UPI')
  const [payAmount, setPayAmount] = useState(0)
  const [payRef, setPayRef] = useState(`TXN${Date.now().toString().slice(-6)}`)
  const [payRemarks, setPayRemarks] = useState('')

  // Customer Transactions View Modal
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null)

  useEffect(() => {
    const q = searchParams.get('q')
    if (q) setSearch(q)
    if (searchParams.get('pay') === '1') {
      setPayOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.customers
      .map((c) => ({
        customer: c,
        stats: getCustomerOutstanding(c, state.salesInvoices, state.creditNotes, state.receipts),
      }))
      .filter(({ customer: c }) => {
        if (!q) return true
        return (
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.gstin.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
        )
      })
  }, [state.customers, state.salesInvoices, state.creditNotes, state.receipts, search])

  const openAddCust = () => {
    setEditing(null)
    setForm({
      code: `C-${1001 + state.customers.length}`,
      name: '',
      type: 'Dental Clinic',
      gstin: '27AABCX0000A1Z5',
      contactPerson: '',
      phone: '+91 98200 00000',
      email: '',
      billingAddress: '',
      shippingAddress: '',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      creditLimit: 500000,
      creditDays: 30,
      openingBalance: 0,
      salesperson: 'Rohan Deshpande',
      status: 'Active',
    })
    setCustOpen(true)
  }

  const openEditCust = (c: Customer) => {
    setEditing(c)
    const { id: _id, ...rest } = c
    setForm(rest)
    setCustOpen(true)
  }

  const handleSaveCust = (e: React.FormEvent) => {
    e.preventDefault()
    if (editing) updateCustomer({ ...form, id: editing.id })
    else addCustomer(form)
    setCustOpen(false)
  }

  const openPayModalFor = (custId?: string) => {
    const targetId = custId || state.customers[0]?.id || ''
    setPayCustomerId(targetId)
    const cust = customerMap.get(targetId)
    const outstanding = cust
      ? getCustomerOutstanding(cust, state.salesInvoices, state.creditNotes, state.receipts).outstanding
      : 0
    setPayAmount(Math.max(0, Math.round(outstanding)))
    setPayRef(`TXN${Date.now().toString().slice(-6)}`)
    setPayRemarks('')
    setPayOpen(true)
  }

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault()
    if (payAmount <= 0) {
      notify('Invalid Amount', 'Enter a payment amount greater than zero.', 'error')
      return
    }
    const openInvoices = state.salesInvoices
      .filter((i) => i.customerId === payCustomerId && i.status !== 'Cancelled' && getInvoiceOutstanding(i) > 0)
      .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate))

    let rem = payAmount
    const allocations: PaymentAllocation[] = []
    for (const inv of openInvoices) {
      if (rem <= 0) break
      const due = getInvoiceOutstanding(inv)
      const take = round2(Math.min(due, rem))
      allocations.push({ invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, allocatedAmount: take })
      rem = round2(rem - take)
    }

    recordCustomerReceipt({
      customerId: payCustomerId,
      date: toISODate(),
      paymentMode: payMode,
      accountName: payMode === 'Cash' ? 'Petty Cash Account' : 'HDFC Bank Current A/C',
      amountReceived: payAmount,
      allocations,
      transactionRef: payRef,
      remarks: payRemarks || `Received via ${payMode}`,
    })
    setPayOpen(false)
  }

  type Row = (typeof rows)[number]

  const custColumns: ColumnDef<Row>[] = [
    {
      key: 'name',
      header: 'Customer Name',
      sortValue: (r) => r.customer.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.customer.name}</div>
          <div className="text-[11px] text-slate-500">
            {r.customer.code} • {r.customer.type} • {r.customer.city}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div>
          <div>{r.customer.contactPerson}</div>
          <div className="text-[11px] text-slate-500">{r.customer.phone}</div>
        </div>
      ),
    },
    {
      key: 'gstin',
      header: 'GSTIN',
      render: (r) => <span className="font-mono text-[11px]">{r.customer.gstin || 'Unregistered'}</span>,
    },
    {
      key: 'sales',
      header: 'Total Sales',
      align: 'right',
      sortValue: (r) => r.stats.invoicedTotal,
      render: (r) => formatINR(r.stats.invoicedTotal),
    },
    {
      key: 'paid',
      header: 'Total Paid',
      align: 'right',
      sortValue: (r) => r.stats.paidTotal,
      render: (r) => <span className="font-medium text-emerald-700">{formatINR(r.stats.paidTotal)}</span>,
    },
    {
      key: 'out',
      header: 'Outstanding Balance',
      align: 'right',
      sortValue: (r) => r.stats.outstanding,
      render: (r) => (
        <span className={`font-bold ${r.stats.outstanding > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
          {formatINR(r.stats.outstanding)}
        </span>
      ),
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="success" onClick={() => openPayModalFor(r.customer.id)}>
            <IndianRupee className="h-3.5 w-3.5" /> Pay
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setViewingCustomer(r.customer)} title="Transactions">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openEditCust(r.customer)} title="Edit Customer">
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  const receiptColumns: ColumnDef<ReceiptEntry>[] = [
    { key: 'num', header: 'Receipt #', render: (r) => <span className="font-mono font-semibold text-navy-900">{r.receiptNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
    { key: 'cust', header: 'Customer', render: (r) => customerMap.get(r.customerId)?.name || '-' },
    { key: 'mode', header: 'Payment Mode', render: (r) => r.paymentMode },
    { key: 'ref', header: 'Reference', render: (r) => <span className="font-mono">{r.transactionRef}</span> },
    { key: 'amt', header: 'Amount Paid', align: 'right', render: (r) => <span className="font-semibold text-emerald-700">{formatINR(r.amountReceived)}</span> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers & Payments"
        subtitle="Manage dental clinics & dealers, track total sales vs paid, and record Cash, Bank, UPI & Cheque payments"
        actions={
          <>
            <Button variant="success" size="sm" onClick={() => openPayModalFor()}>
              <IndianRupee className="h-3.5 w-3.5" /> Record Payment
            </Button>
            <Button variant="accent" size="sm" onClick={openAddCust}>
              <Plus className="h-3.5 w-3.5" /> Add Customer
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="customers">Customers ({state.customers.length})</TabsTrigger>
          <TabsTrigger value="payments">Payment History ({state.receipts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="customers" className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer name, contact, city or GSTIN..."
                className="pl-8"
              />
            </div>
          </div>

          <DataTable
            data={rows}
            columns={custColumns}
            keyExtractor={(r) => r.customer.id}
            onRowClick={(r) => setViewingCustomer(r.customer)}
          />
        </TabsContent>

        <TabsContent value="payments">
          <DataTable data={state.receipts} columns={receiptColumns} keyExtractor={(r) => r.id} />
        </TabsContent>
      </Tabs>

      {/* Add / Edit Customer Modal */}
      <Dialog open={custOpen} onOpenChange={setCustOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add Customer'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCust} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div><label className="font-medium">Customer Code *</label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></div>
            <div><label className="font-medium">Customer Name *</label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div>
              <label className="font-medium">Segment</label>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CustomerType })}>
                {CUSTOMER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </div>
            <div><label className="font-medium">GSTIN</label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
            <div><label className="font-medium">Contact Person</label><Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></div>
            <div><label className="font-medium">Phone *</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /></div>
            <div><label className="font-medium">City</label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
            <div><label className="font-medium">State & Code</label>
              <div className="flex gap-2">
                <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                <Input className="w-20" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
              </div>
            </div>
            <div className="sm:col-span-2"><label className="font-medium">Address</label><Input value={form.billingAddress} onChange={(e) => setForm({ ...form, billingAddress: e.target.value, shippingAddress: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setCustOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Save Customer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Record Payment Modal */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Customer Payment</DialogTitle>
            <DialogDescription>Automatically settles oldest open invoices and updates customer outstanding.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
            <div>
              <label className="font-medium text-slate-700">Customer *</label>
              <Select
                value={payCustomerId}
                onChange={(e) => {
                  const cid = e.target.value
                  setPayCustomerId(cid)
                  const c = customerMap.get(cid)
                  if (c) {
                    const out = getCustomerOutstanding(c, state.salesInvoices, state.creditNotes, state.receipts).outstanding
                    setPayAmount(Math.max(0, Math.round(out)))
                  }
                }}
              >
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                <label className="font-medium text-slate-700">Amount Received (₹) *</label>
                <Input type="number" min={1} value={payAmount || ''} onChange={(e) => setPayAmount(Number(e.target.value))} required />
              </div>
            </div>
            <div>
              <label className="font-medium text-slate-700">Transaction / Cheque Reference</label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
            <div>
              <label className="font-medium text-slate-700">Remarks</label>
              <Input value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder="Optional note..." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
              <Button type="submit" variant="success">Save Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Transaction History Modal */}
      <Dialog open={Boolean(viewingCustomer)} onOpenChange={(o) => !o && setViewingCustomer(null)}>
        <DialogContent className="max-w-3xl">
          {viewingCustomer && (
            <>
              <DialogHeader>
                <DialogTitle>{viewingCustomer.name} — Transactions</DialogTitle>
                <DialogDescription>
                  GSTIN: {viewingCustomer.gstin || 'Unregistered'} • {viewingCustomer.contactPerson} ({viewingCustomer.phone})
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3">
                  <div>
                    <div className="text-slate-500">Total Sales</div>
                    <strong className="text-sm">{formatINR(getCustomerOutstanding(viewingCustomer, state.salesInvoices, state.creditNotes, state.receipts).invoicedTotal)}</strong>
                  </div>
                  <div>
                    <div className="text-slate-500">Total Paid</div>
                    <strong className="text-sm text-emerald-700">{formatINR(getCustomerOutstanding(viewingCustomer, state.salesInvoices, state.creditNotes, state.receipts).paidTotal)}</strong>
                  </div>
                  <div>
                    <div className="text-slate-500">Outstanding</div>
                    <strong className="text-sm text-red-600">{formatINR(getCustomerOutstanding(viewingCustomer, state.salesInvoices, state.creditNotes, state.receipts).outstanding)}</strong>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-semibold text-slate-800">Invoices</div>
                  <div className="max-h-40 overflow-y-auto rounded border">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50">
                        <tr><th className="p-2 text-left">Invoice #</th><th className="p-2 text-left">Date</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Paid</th></tr>
                      </thead>
                      <tbody className="divide-y">
                        {state.salesInvoices
                          .filter((i) => i.customerId === viewingCustomer.id)
                          .map((i) => (
                            <tr key={i.id}>
                              <td className="p-2 font-mono">{i.invoiceNumber}</td>
                              <td className="p-2">{formatDate(i.invoiceDate)}</td>
                              <td className="p-2 text-right">{formatINR(i.grandTotal)}</td>
                              <td className="p-2 text-right text-emerald-700">{formatINR(i.paidAmount)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-semibold text-slate-800">Payments Recorded</div>
                  <div className="max-h-36 overflow-y-auto rounded border">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50">
                        <tr><th className="p-2 text-left">Receipt #</th><th className="p-2 text-left">Date</th><th className="p-2 text-left">Mode</th><th className="p-2 text-right">Amount</th></tr>
                      </thead>
                      <tbody className="divide-y">
                        {state.receipts
                          .filter((r) => r.customerId === viewingCustomer.id)
                          .map((r) => (
                            <tr key={r.id}>
                              <td className="p-2 font-mono">{r.receiptNumber}</td>
                              <td className="p-2">{formatDate(r.date)}</td>
                              <td className="p-2">{r.paymentMode}</td>
                              <td className="p-2 text-right font-semibold text-emerald-700">{formatINR(r.amountReceived)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
