import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileText, Plus, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateLineItem, getCustomerOutstanding } from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, toISODate } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import type { LineItemBase, SalesOrder } from '@/types/erp'

export function OrdersSalesPage() {
  const { state, createSalesOrder, convertOrderToInvoice, notify } = useERP()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [tab, setTab] = useState<'all' | 'pending' | 'completed'>('all')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null)

  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [orderDate, setOrderDate] = useState(toISODate())
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const p = state.products[0]
    const c = state.customers[0]
    return p && c
      ? [calculateLineItem({ id: 'ORD-1', product: p, qty: 2 }, state.companySettings.stateCode, c.stateCode)]
      : []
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
  const custStats = useMemo(
    () =>
      selectedCustomer
        ? getCustomerOutstanding(selectedCustomer, state.salesInvoices, state.creditNotes, state.receipts)
        : null,
    [selectedCustomer, state.salesInvoices, state.creditNotes, state.receipts]
  )

  const isCompleted = (o: SalesOrder) => o.status === 'Invoiced' || o.status === 'Completed'
  const pendingCount = useMemo(
    () => state.salesOrders.filter((o) => !isCompleted(o) && o.status !== 'Cancelled').length,
    [state.salesOrders]
  )
  const completedCount = useMemo(
    () => state.salesOrders.filter((o) => isCompleted(o)).length,
    [state.salesOrders]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.salesOrders.filter((o) => {
      if (tab === 'pending' && (isCompleted(o) || o.status === 'Cancelled')) return false
      if (tab === 'completed' && !isCompleted(o)) return false
      if (!q) return true
      const cname = customerMap.get(o.customerId)?.name.toLowerCase() || ''
      return o.orderNumber.toLowerCase().includes(q) || cname.includes(q)
    })
  }, [state.salesOrders, customerMap, tab, search])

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

  const handleCreateOrder = () => {
    if (!customerId || items.length === 0) {
      notify('Incomplete Order', 'Please select a customer and add at least one product.', 'error')
      return
    }
    const created = createSalesOrder({
      customerId,
      orderDate,
      expectedDeliveryDate: addDaysISO(orderDate, 3),
      salesperson: selectedCustomer?.salesperson || 'Rohan Deshpande',
      items,
      status: 'Confirmed',
    })
    setCreateOpen(false)
    setSelectedOrder(created)
  }

  const columns: ColumnDef<SalesOrder>[] = [
    {
      key: 'num',
      header: 'Order #',
      sortValue: (o) => o.orderNumber,
      render: (o) => <span className="font-mono font-semibold text-navy-900">{o.orderNumber}</span>,
    },
    { key: 'date', header: 'Date', sortValue: (o) => o.orderDate, render: (o) => formatDate(o.orderDate) },
    {
      key: 'cust',
      header: 'Customer',
      sortValue: (o) => customerMap.get(o.customerId)?.name || '',
      render: (o) => (
        <div>
          <div className="font-medium text-slate-900">{customerMap.get(o.customerId)?.name}</div>
          <div className="text-[11px] text-slate-500">{customerMap.get(o.customerId)?.city}</div>
        </div>
      ),
    },
    { key: 'items', header: 'Products', align: 'center', render: (o) => `${o.items.length} SKUs` },
    {
      key: 'total',
      header: 'Total Amount',
      align: 'right',
      sortValue: (o) => o.grandTotal,
      render: (o) => <span className="font-semibold">{formatINR(o.grandTotal)}</span>,
    },
    {
      key: 'stage',
      header: 'Order Status',
      render: (o) => <StatusBadge status={isCompleted(o) ? 'Completed' : o.status === 'Cancelled' ? 'Cancelled' : 'Pending'} />,
    },
    {
      key: 'act',
      header: 'Invoice Action',
      align: 'right',
      render: (o) => (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
          {o.invoiceId ? (
            <Button size="sm" variant="outline" onClick={() => navigate(`/invoices?view=${o.invoiceId}`)}>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> View Invoice
            </Button>
          ) : o.status !== 'Cancelled' ? (
            <Button
              size="sm"
              variant="accent"
              onClick={() => {
                const inv = convertOrderToInvoice(o.id)
                if (inv) navigate(`/invoices?view=${inv.id}`)
              }}
            >
              <FileText className="h-3.5 w-3.5" /> Convert to Invoice
            </Button>
          ) : (
            <span className="text-xs text-slate-400">Cancelled</span>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders & Sales"
        subtitle="Create customer orders, verify available stock, track pending vs completed orders, and convert to GST invoices"
        actions={
          <Button variant="accent" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Create Customer Order
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="all">All Orders ({state.salesOrders.length})</TabsTrigger>
          <TabsTrigger value="pending">Pending Orders ({pendingCount})</TabsTrigger>
          <TabsTrigger value="completed">Completed / Invoiced ({completedCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order # or customer name..."
            className="pl-8"
          />
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(o) => o.id}
        onRowClick={(o) => setSelectedOrder(o)}
      />

      {/* Create Customer Order Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Create Customer Order</DialogTitle>
            <DialogDescription>Select customer and dental products; available stock & GST totals calculate automatically.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Customer *</label>
                <Select value={customerId} onChange={(e) => handleCustomerChange(e.target.value)}>
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.city})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Order Date</label>
                <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
              </div>
            </div>

            {selectedCustomer && custStats && (
              <div className="flex flex-wrap justify-between gap-2 rounded-lg border bg-slate-50 p-3 text-xs">
                <div>
                  <strong>{selectedCustomer.name}</strong> • GSTIN: {selectedCustomer.gstin || 'Unregistered'}
                </div>
                <div>
                  Outstanding: <strong className="text-navy-900">{formatINR(custStats.outstanding)}</strong>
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

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="button" variant="accent" onClick={handleCreateOrder}>
                Save & Confirm Order
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Order Quick View Modal */}
      <Dialog open={Boolean(selectedOrder)} onOpenChange={(o) => !o && setSelectedOrder(null)}>
        <DialogContent className="max-w-2xl">
          {selectedOrder && (
            <>
              <DialogHeader>
                <DialogTitle>Order Details — {selectedOrder.orderNumber}</DialogTitle>
                <DialogDescription>
                  {customerMap.get(selectedOrder.customerId)?.name} • {formatDate(selectedOrder.orderDate)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="max-h-[45vh] overflow-y-auto rounded border">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b">
                      <tr>
                        <th className="p-2 text-center w-8">#</th>
                        <th className="p-2 text-left">Product</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Rate</th>
                        <th className="p-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {selectedOrder.items.map((it, idx) => (
                        <tr key={it.id}>
                          <td className="p-2 text-center text-slate-500">{idx + 1}</td>
                          <td className="p-2">{it.productName}</td>
                          <td className="p-2 text-right">{it.qty} {it.uom}</td>
                          <td className="p-2 text-right">{formatINR(it.rate)}</td>
                          <td className="p-2 text-right font-semibold">{formatINR(it.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between rounded bg-slate-50 p-3">
                  <div>
                    <span className="text-slate-600 mr-2">{selectedOrder.items.length} Items •</span>
                    Grand Total: <strong className="text-base text-navy-900">{formatINR(selectedOrder.grandTotal)}</strong>
                  </div>
                  {!selectedOrder.invoiceId && selectedOrder.status !== 'Cancelled' && (
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={() => {
                        const inv = convertOrderToInvoice(selectedOrder.id)
                        setSelectedOrder(null)
                        if (inv) navigate(`/invoices?view=${inv.id}`)
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" /> Convert to GST Invoice
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
