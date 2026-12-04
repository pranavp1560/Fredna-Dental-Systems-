import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileText, PackageCheck, Plus, Printer, Search, Truck, XCircle } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import {
  calculateLineItem,
  getCustomerOutstanding,
  suggestFEFOBatches,
} from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import type { LineItemBase, SalesOrder, SalesOrderStatus } from '@/types/erp'

export function SalesOrdersPage() {
  const {
    state,
    createSalesOrder,
    reserveOrderStock,
    dispatchSalesOrder,
    convertOrderToInvoice,
    cancelSalesOrder,
    notify,
  } = useERP()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null)
  const [challanOpen, setChallanOpen] = useState(false)

  // New Order Form State
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [orderDate, setOrderDate] = useState(toISODate())
  const [expectedDate, setExpectedDate] = useState(addDaysISO(toISODate(), 3))
  const [salesperson, setSalesperson] = useState('Rohan Deshpande')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const p = state.products[0]
    const c = state.customers[0]
    if (!p || !c) return []
    return [
      calculateLineItem(
        { id: 'INIT-1', product: p, qty: 2, discountPercent: 0 },
        state.companySettings.stateCode,
        c.stateCode
      ),
    ]
  })

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true)
      setSearchParams({}, { replace: true })
    }
    const ordId = searchParams.get('order')
    if (ordId) {
      const found = state.salesOrders.find((o) => o.id === ordId)
      if (found) setSelectedOrder(found)
    }
  }, [searchParams, setSearchParams, state.salesOrders])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const selectedCustomer = customerMap.get(customerId)
  const customerStats = useMemo(() => {
    if (!selectedCustomer) return null
    return getCustomerOutstanding(selectedCustomer, state.salesInvoices, state.creditNotes, state.receipts)
  }, [selectedCustomer, state.salesInvoices, state.creditNotes, state.receipts])

  // Recompute tax split when customer changes
  const handleCustomerChange = (newCustId: string) => {
    setCustomerId(newCustId)
    const c = customerMap.get(newCustId)
    if (!c) return
    const prodMap = new Map(state.products.map((p) => [p.id, p]))
    setItems((prev) =>
      prev.map((it) => {
        const prod = prodMap.get(it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: it.discountPercent },
          state.companySettings.stateCode,
          c.stateCode
        )
      })
    )
  }

  const handleSaveOrder = (status: SalesOrderStatus) => {
    if (!customerId || items.length === 0) {
      notify('Incomplete Order', 'Select a customer and add at least one product.', 'error')
      return
    }
    const created = createSalesOrder({
      customerId,
      orderDate,
      expectedDeliveryDate: expectedDate,
      salesperson,
      items,
      status,
      notes,
    })
    setCreateOpen(false)
    setSelectedOrder(created)
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.salesOrders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false
      if (!q) return true
      const cname = customerMap.get(o.customerId)?.name.toLowerCase() || ''
      return o.orderNumber.toLowerCase().includes(q) || cname.includes(q)
    })
  }, [state.salesOrders, customerMap, search, statusFilter])

  // Keep selectedOrder synced with state updates
  const liveSelected = selectedOrder ? state.salesOrders.find((o) => o.id === selectedOrder.id) || selectedOrder : null

  const columns: ColumnDef<SalesOrder>[] = [
    {
      key: 'num',
      header: 'Order #',
      sortValue: (o) => o.orderNumber,
      render: (o) => <span className="font-mono font-semibold text-navy-900">{o.orderNumber}</span>,
    },
    { key: 'date', header: 'Order Date', sortValue: (o) => o.orderDate, render: (o) => formatDate(o.orderDate) },
    {
      key: 'cust',
      header: 'Customer',
      sortValue: (o) => customerMap.get(o.customerId)?.name || '',
      render: (o) => {
        const c = customerMap.get(o.customerId)
        return (
          <div>
            <div className="font-medium text-slate-900">{c?.name}</div>
            <div className="text-[11px] text-slate-500">
              {c?.code} • {c?.city}
            </div>
          </div>
        )
      },
    },
    { key: 'items', header: 'Items', align: 'center', render: (o) => `${o.items.length} SKUs` },
    {
      key: 'total',
      header: 'Grand Total',
      align: 'right',
      sortValue: (o) => o.grandTotal,
      render: (o) => <span className="font-semibold">{formatINR(o.grandTotal)}</span>,
    },
    {
      key: 'res',
      header: 'Stock',
      align: 'center',
      render: (o) =>
        o.stockReserved ? (
          <span className="text-[11px] font-medium text-blue-700">Reserved</span>
        ) : (
          <span className="text-[11px] text-slate-400">-</span>
        ),
    },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales Orders"
        subtitle="Manage dental clinic & distributor orders from Draft → Confirmed → Dispatched → Invoiced"
        actions={
          <Button variant="accent" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Create Sales Order
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order # or customer..." className="pl-8" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
          <option value="ALL">All Statuses ({state.salesOrders.length})</option>
          {['Draft', 'Confirmed', 'Processing', 'Dispatched', 'Invoiced', 'Completed', 'Cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(o) => o.id}
        onRowClick={(o) => setSelectedOrder(o)}
      />

      {/* Create Sales Order Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Create New Sales Order</DialogTitle>
            <DialogDescription>Select dental clinic/dealer, verify credit limit & stock, and confirm order.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Customer *</label>
                <Select value={customerId} onChange={(e) => handleCustomerChange(e.target.value)}>
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.state})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Order Date</label>
                <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Expected Delivery</label>
                <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </div>
            </div>

            {selectedCustomer && customerStats && (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
                <div>
                  <div className="font-semibold text-slate-900">
                    {selectedCustomer.name} ({selectedCustomer.code})
                  </div>
                  <div className="text-slate-600">GSTIN: {selectedCustomer.gstin || 'Unregistered'}</div>
                  <div className="text-slate-500">Ph: {selectedCustomer.phone}</div>
                </div>
                <div>
                  <div className="font-medium text-slate-700">Billing & Shipping Address</div>
                  <div className="text-slate-600">{selectedCustomer.billingAddress}</div>
                </div>
                <div className="space-y-0.5 sm:text-right">
                  <div>
                    Payment Terms: <strong>Net {selectedCustomer.creditDays} Days</strong>
                  </div>
                  <div>
                    Credit Limit: <strong>{formatINR(selectedCustomer.creditLimit)}</strong>
                  </div>
                  <div>
                    Outstanding:{' '}
                    <strong className={customerStats.outstanding > selectedCustomer.creditLimit ? 'text-red-600' : 'text-navy-900'}>
                      {formatINR(customerStats.outstanding)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            <LineItemsEditor
              products={state.products}
              items={items}
              onChange={setItems}
              companyStateCode={state.companySettings.stateCode}
              partyStateCode={selectedCustomer?.stateCode || '27'}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-700">Salesperson</label>
                <Select value={salesperson} onChange={(e) => setSalesperson(e.target.value)}>
                  <option value="Rohan Deshpande">Rohan Deshpande</option>
                  <option value="Ananya Nair">Ananya Nair</option>
                  <option value="Karan Malhotra">Karan Malhotra</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Order Notes</label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery instructions, shade notes..." />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="button" variant="secondary" onClick={() => handleSaveOrder('Draft')}>
                Save as Draft
              </Button>
              <Button type="button" variant="accent" onClick={() => handleSaveOrder('Confirmed')}>
                Confirm & Reserve Stock
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Order Details & Actions Modal */}
      <Dialog open={Boolean(liveSelected)} onOpenChange={(o) => !o && setSelectedOrder(null)}>
        <DialogContent className="max-w-3xl">
          {liveSelected && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between pr-6">
                  <div>
                    <DialogTitle>Sales Order {liveSelected.orderNumber}</DialogTitle>
                    <DialogDescription>
                      {customerMap.get(liveSelected.customerId)?.name} • Date: {formatDate(liveSelected.orderDate)}
                    </DialogDescription>
                  </div>
                  <StatusBadge status={liveSelected.status} />
                </div>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                <div className="overflow-x-auto rounded border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left">Product</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Rate</th>
                        <th className="p-2 text-right">Disc%</th>
                        <th className="p-2 text-right">Taxable</th>
                        <th className="p-2 text-right">Total</th>
                        <th className="p-2 text-left">FEFO Suggestion</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {liveSelected.items.map((it) => {
                        const fefo = suggestFEFOBatches(it.productId, it.qty, state.batches)
                        return (
                          <tr key={it.id}>
                            <td className="p-2">
                              <div className="font-medium text-slate-900">{it.productName}</div>
                              <div className="text-[10px] text-slate-500">{it.sku}</div>
                            </td>
                            <td className="p-2 text-right">{it.qty} {it.uom}</td>
                            <td className="p-2 text-right">{formatINR(it.rate)}</td>
                            <td className="p-2 text-right">{it.discountPercent}%</td>
                            <td className="p-2 text-right">{formatINR(it.taxableAmount)}</td>
                            <td className="p-2 text-right font-semibold">{formatINR(it.totalAmount)}</td>
                            <td className="p-2 font-mono text-[11px] text-blue-700">
                              {it.batchNumber || fefo[0]?.batch.batchNumber || 'Non-Batch'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
                  <div>
                    <span className="text-slate-500">Order Grand Total: </span>
                    <strong className="text-base text-navy-900">{formatINR(liveSelected.grandTotal)}</strong>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!liveSelected.stockReserved && liveSelected.status === 'Draft' && (
                      <Button size="sm" variant="outline" onClick={() => reserveOrderStock(liveSelected.id)}>
                        <PackageCheck className="h-3.5 w-3.5" /> Reserve Stock
                      </Button>
                    )}
                    {(liveSelected.status === 'Draft' ||
                      liveSelected.status === 'Confirmed' ||
                      liveSelected.status === 'Processing') && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => dispatchSalesOrder(liveSelected.id)}
                      >
                        <Truck className="h-3.5 w-3.5" /> Dispatch (FEFO)
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setChallanOpen(true)}>
                      <Printer className="h-3.5 w-3.5" /> Delivery Challan
                    </Button>
                    {!liveSelected.invoiceId && liveSelected.status !== 'Cancelled' && (
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() => {
                          const inv = convertOrderToInvoice(liveSelected.id)
                          if (inv) {
                            setSelectedOrder(null)
                            navigate(`/sales/invoices?view=${inv.id}`)
                          }
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" /> Generate GST Invoice
                      </Button>
                    )}
                    {liveSelected.invoiceId && (
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => {
                          setSelectedOrder(null)
                          navigate(`/sales/invoices?view=${liveSelected.invoiceId}`)
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> View Linked Invoice
                      </Button>
                    )}
                    {liveSelected.status !== 'Cancelled' && !liveSelected.invoiceId && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => cancelSalesOrder(liveSelected.id)}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel Order
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delivery Challan Print Modal */}
      <Dialog open={challanOpen} onOpenChange={setChallanOpen}>
        <DialogContent className="max-w-2xl">
          {liveSelected && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b pb-3 no-print">
                <h3 className="text-sm font-bold">Delivery Challan Preview</h3>
                <Button size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Print Challan
                </Button>
              </div>
              <div className="border p-4 rounded text-xs space-y-3">
                <div className="flex justify-between border-b pb-2">
                  <div>
                    <div className="font-bold text-sm text-navy-900">{state.companySettings.companyName}</div>
                    <div>{state.companySettings.address}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">DELIVERY CHALLAN</div>
                    <div>Challan #: {liveSelected.deliveryChallanNumber || `DC-${liveSelected.orderNumber}`}</div>
                    <div>Order #: {liveSelected.orderNumber}</div>
                  </div>
                </div>
                <div>
                  <strong>Consignee:</strong> {customerMap.get(liveSelected.customerId)?.name} —{' '}
                  {customerMap.get(liveSelected.customerId)?.shippingAddress}
                </div>
                <table className="w-full border-collapse border text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border p-1.5 text-left">Item</th>
                      <th className="border p-1.5 text-left">SKU</th>
                      <th className="border p-1.5 text-left">Batch #</th>
                      <th className="border p-1.5 text-right">Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveSelected.items.map((it) => (
                      <tr key={it.id}>
                        <td className="border p-1.5">{it.productName}</td>
                        <td className="border p-1.5 font-mono">{it.sku}</td>
                        <td className="border p-1.5 font-mono">{it.batchNumber || '-'}</td>
                        <td className="border p-1.5 text-right">{it.qty} {it.uom}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
