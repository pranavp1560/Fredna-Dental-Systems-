import React, { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Lock, Mail, MapPin, Phone, Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import {
  getCustomerOutstanding,
  getInvoiceOutstanding,
  getInvoiceStatusComputed,
} from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { StatusBadge } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export function SalesmanCustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, activeUser, getScopedSalesmanCustomers } = useERP()
  const [tab, setTab] = useState<'orders' | 'invoices'>('orders')

  const assigned = getScopedSalesmanCustomers()
  const customer = assigned.find((c) => c.id === id)
  const canViewBal = Boolean(activeUser?.canViewOutstanding ?? true)

  const orders = useMemo(
    () =>
      state.salesOrders
        .filter((o) => o.customerId === id)
        .sort((a, b) => b.orderDate.localeCompare(a.orderDate)),
    [state.salesOrders, id]
  )

  const invoices = useMemo(
    () =>
      state.salesInvoices
        .filter((i) => i.customerId === id)
        .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
    [state.salesInvoices, id]
  )

  if (!customer) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/salesman/customers')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Customers
        </button>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-xs text-amber-900">
          <Lock className="mx-auto mb-2 h-7 w-7 text-amber-600" />
          <div className="font-bold">Customer Not Accessible</div>
          <p className="mt-1">This customer does not exist or is not assigned to your salesman account.</p>
        </div>
      </div>
    )
  }

  const stats = canViewBal
    ? getCustomerOutstanding(customer, state.salesInvoices, state.creditNotes, state.receipts)
    : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/salesman/customers')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" /> All Customers
        </button>
        <Button
          size="sm"
          className="h-9 rounded-xl bg-blue-600 text-xs hover:bg-blue-700"
          onClick={() => navigate(`/salesman/new-order?customer=${customer.id}`)}
        >
          <Plus className="h-3.5 w-3.5" /> New Order
        </Button>
      </div>

      {/* Customer Info Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-blue-600">{customer.code}</span>
              <Badge variant="slate">{customer.type}</Badge>
            </div>
            <h1 className="mt-1 text-base font-bold text-slate-900">{customer.name}</h1>
          </div>
          <StatusBadge status={customer.status} />
        </div>

        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Phone className="h-3.5 w-3.5 text-slate-400" />
            <span>
              {customer.contactPerson} • {customer.phone}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 text-slate-400" />
            <span>{customer.email}</span>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{customer.billingAddress}</span>
          </div>
          {customer.gstin && (
            <div className="text-[11px] text-slate-500">
              GSTIN: <strong className="font-mono text-slate-700">{customer.gstin}</strong>
            </div>
          )}
        </div>

        {stats && (
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
            <div>
              <div className="text-[10px] text-slate-500">Total Billed</div>
              <div className="mt-0.5 font-bold text-slate-900 tabular-nums">{formatINR(stats.invoicedTotal)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Paid</div>
              <div className="mt-0.5 font-bold text-emerald-700 tabular-nums">{formatINR(stats.paidTotal)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Outstanding</div>
              <div className="mt-0.5 font-bold text-red-600 tabular-nums">{formatINR(stats.outstanding)}</div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs: Order History vs Invoices */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
            tab === 'orders' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'
          }`}
        >
          Orders ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('invoices')}
          className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
            tab === 'invoices' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'
          }`}
        >
          Invoices ({invoices.length})
        </button>
      </div>

      {tab === 'orders' ? (
        <div className="space-y-2.5">
          {orders.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-white p-6 text-center text-xs text-slate-500">
              No previous orders for this customer.
            </div>
          ) : (
            orders.map((o) => (
              <div
                key={o.id}
                onClick={() => navigate(`/salesman/orders?order=${o.id}`)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-navy-900">{o.orderNumber}</span>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {formatDate(o.orderDate)} • {o.items.length} items
                    {o.invoiceNumber ? ` • ${o.invoiceNumber}` : ''}
                  </div>
                </div>
                <div className="text-right font-bold text-slate-900 tabular-nums">{formatINR(o.grandTotal)}</div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-white p-6 text-center text-xs text-slate-500">
              No invoices billed yet for this customer.
            </div>
          ) : (
            invoices.map((inv) => {
              const status = getInvoiceStatusComputed(inv)
              const pending = getInvoiceOutstanding(inv)
              return (
                <div key={inv.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-navy-900">{inv.invoiceNumber}</span>
                    <StatusBadge status={status} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatDate(inv.invoiceDate)} {inv.orderReference ? `• Ref ${inv.orderReference}` : ''}</span>
                    <span className="font-bold text-slate-900 tabular-nums">{formatINR(inv.grandTotal)}</span>
                  </div>
                  {canViewBal && pending > 0 && (
                    <div className="mt-1.5 text-right text-[11px] font-medium text-red-600">
                      Pending Balance: {formatINR(pending)}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
