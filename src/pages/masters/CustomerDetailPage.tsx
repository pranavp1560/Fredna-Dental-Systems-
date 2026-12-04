import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, IndianRupee } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getCustomerOutstanding, getInvoiceOutstanding, getInvoiceStatusComputed } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state } = useERP()

  const customer = state.customers.find((c) => c.id === id)

  const orders = useMemo(() => state.salesOrders.filter((o) => o.customerId === id), [state.salesOrders, id])
  const invoices = useMemo(() => state.salesInvoices.filter((i) => i.customerId === id), [state.salesInvoices, id])
  const receipts = useMemo(() => state.receipts.filter((r) => r.customerId === id), [state.receipts, id])
  const creditNotes = useMemo(() => state.creditNotes.filter((c) => c.customerId === id), [state.creditNotes, id])

  if (!customer) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate('/masters/customers')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
        </Button>
        <Card><CardContent className="p-8 text-center text-sm text-slate-500">Customer not found.</CardContent></Card>
      </div>
    )
  }

  const stats = getCustomerOutstanding(customer, state.salesInvoices, state.creditNotes, state.receipts)

  return (
    <div className="space-y-5">
      <PageHeader
        title={customer.name}
        subtitle={`${customer.code} • ${customer.type} • GSTIN: ${customer.gstin || 'Unregistered'} • ${customer.city}, ${customer.state}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/masters/customers')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(`/accounts/customer-ledger?customer=${customer.id}`)}>
              <BookOpen className="h-3.5 w-3.5" /> Open Full Ledger
            </Button>
            <Button variant="success" size="sm" onClick={() => navigate(`/accounts/receipts?customer=${customer.id}`)}>
              <IndianRupee className="h-3.5 w-3.5" /> Record Receipt
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Total Invoiced</div><div className="mt-1 text-lg font-bold">{formatINR(stats.invoicedTotal)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Total Receipts</div><div className="mt-1 text-lg font-bold text-emerald-700">{formatINR(stats.paidTotal)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Credit Notes</div><div className="mt-1 text-lg font-bold text-blue-700">{formatINR(stats.creditNoteTotal)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Net Outstanding</div><div className="mt-1 text-lg font-bold text-red-600">{formatINR(stats.outstanding)}</div></CardContent></Card>
      </div>

      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">Invoice History ({invoices.length})</TabsTrigger>
          <TabsTrigger value="orders">Order History ({orders.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments / Receipts ({receipts.length})</TabsTrigger>
          <TabsTrigger value="credits">Credit Notes ({creditNotes.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5 text-left">Invoice #</th>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5 text-right">Paid</th>
                    <th className="p-2.5 text-right">Balance</th>
                    <th className="p-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {invoices.map((i) => (
                    <tr key={i.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/sales/invoices?view=${i.id}`)}>
                      <td className="p-2.5 font-mono font-semibold text-blue-600">{i.invoiceNumber}</td>
                      <td className="p-2.5">{formatDate(i.invoiceDate)}</td>
                      <td className="p-2.5 text-right">{formatINR(i.grandTotal)}</td>
                      <td className="p-2.5 text-right text-emerald-700">{formatINR(i.paidAmount)}</td>
                      <td className="p-2.5 text-right font-semibold text-red-600">{formatINR(getInvoiceOutstanding(i))}</td>
                      <td className="p-2.5 text-right"><StatusBadge status={getInvoiceStatusComputed(i)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5 text-left">Order #</th>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-right">Items</th>
                    <th className="p-2.5 text-right">Total</th>
                    <th className="p-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/sales/orders?order=${o.id}`)}>
                      <td className="p-2.5 font-mono font-semibold text-blue-600">{o.orderNumber}</td>
                      <td className="p-2.5">{formatDate(o.orderDate)}</td>
                      <td className="p-2.5 text-right">{o.items.length}</td>
                      <td className="p-2.5 text-right font-semibold">{formatINR(o.grandTotal)}</td>
                      <td className="p-2.5 text-right"><StatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5 text-left">Receipt #</th>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-left">Mode</th>
                    <th className="p-2.5 text-left">Ref</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {receipts.map((r) => (
                    <tr key={r.id}>
                      <td className="p-2.5 font-mono font-semibold">{r.receiptNumber}</td>
                      <td className="p-2.5">{formatDate(r.date)}</td>
                      <td className="p-2.5">{r.paymentMode}</td>
                      <td className="p-2.5 font-mono">{r.transactionRef}</td>
                      <td className="p-2.5 text-right font-semibold text-emerald-700">{formatINR(r.amountReceived)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="credits">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5 text-left">Credit Note #</th>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-left">Invoice Ref</th>
                    <th className="p-2.5 text-left">Reason</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {creditNotes.map((cn) => (
                    <tr key={cn.id}>
                      <td className="p-2.5 font-mono font-semibold">{cn.creditNoteNumber}</td>
                      <td className="p-2.5">{formatDate(cn.date)}</td>
                      <td className="p-2.5 font-mono">{cn.invoiceNumber}</td>
                      <td className="p-2.5">{cn.reason}</td>
                      <td className="p-2.5 text-right font-semibold">{formatINR(cn.totalAmount)}</td>
                    </tr>
                  ))}
                  {creditNotes.length === 0 && (
                    <tr><td colSpan={5} className="p-6 text-center text-slate-400">No credit notes issued.</td></tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
