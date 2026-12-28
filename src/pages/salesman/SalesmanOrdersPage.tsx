import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Calendar, Edit3, Plus, Search, Trash2 } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR } from '@/lib/formatters'
import type { SalesOrder } from '@/types/erp'
import { StatusBadge } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'

export function SalesmanOrdersPage() {
  const { state, activeUser, getScopedSalesmanCustomers, getScopedSalesmanOrders, deleteDraftSalesOrder } = useERP()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'ALL')
  const [customerFilter, setCustomerFilter] = useState('ALL')
  const [dateFilter, setDateFilter] = useState('')
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState<SalesOrder | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<SalesOrder | null>(null)

  const assignedCustomers = getScopedSalesmanCustomers()
  const myOrders = getScopedSalesmanOrders()
  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  useEffect(() => {
    const qOrder = searchParams.get('order')
    if (qOrder) {
      const found = myOrders.find((o) => o.id === qOrder || o.orderNumber === qOrder)
      if (found) setViewing(found)
    }
    const qStatus = searchParams.get('status')
    if (qStatus) setStatusFilter(qStatus)
  }, [searchParams, myOrders])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return myOrders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false
      if (customerFilter !== 'ALL' && o.customerId !== customerFilter) return false
      if (dateFilter && o.orderDate !== dateFilter) return false
      if (!q) return true
      const cname = customerMap.get(o.customerId)?.name.toLowerCase() || ''
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        cname.includes(q) ||
        (o.invoiceNumber?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [myOrders, statusFilter, customerFilter, dateFilter, search, customerMap])

  const canEditDraft = Boolean(activeUser?.canEditOwnDraftOrders ?? true)
  const canDeleteDraft = Boolean(activeUser?.canDeleteOwnDraftOrders ?? false)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">My Orders</h1>
          <p className="text-xs text-slate-500">Synchronized with Fredna ERP Order & Invoice lifecycle</p>
        </div>
        <Button
          size="sm"
          className="h-9 rounded-xl bg-blue-600 text-xs hover:bg-blue-700"
          onClick={() => navigate('/salesman/new-order')}
        >
          <Plus className="h-3.5 w-3.5" /> New
        </Button>
      </div>

      {/* Status Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {['ALL', 'Draft', 'Approved', 'Invoiced'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === st
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st === 'ALL' ? `All (${myOrders.length})` : st}
          </button>
        ))}
      </div>

      {/* Search + Customer + Date Filters */}
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, invoice #, or customer..."
            className="h-10 rounded-xl pl-9 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="h-9 rounded-xl text-xs"
          >
            <option value="ALL">All Customers</option>
            {assignedCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-9 rounded-xl pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Order Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No orders match your filters.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((o) => {
            const cust = customerMap.get(o.customerId)
            return (
              <div
                key={o.id}
                onClick={() => setViewing(o)}
                className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-blue-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-900">{o.orderNumber}</span>
                      <StatusBadge status={o.status} />
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">{cust?.name || 'Customer'}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900 tabular-nums">{formatINR(o.grandTotal)}</div>
                    <div className="text-[11px] text-slate-500">{formatDate(o.orderDate)}</div>
                  </div>
                </div>

                <div
                  className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-slate-500">
                    {o.items.length} item{o.items.length === 1 ? '' : 's'}
                    {o.invoiceNumber ? (
                      <span className="ml-2 font-mono font-semibold text-emerald-700">• Inv: {o.invoiceNumber}</span>
                    ) : null}
                  </span>

                  <div className="flex gap-1.5">
                    {o.status === 'Draft' && canEditDraft && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                        onClick={() => navigate(`/salesman/new-order?edit=${o.id}`)}
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </Button>
                    )}
                    {o.status === 'Draft' && canDeleteDraft && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-lg px-2 text-[11px] text-red-600"
                        onClick={() => setConfirmDelete(o)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Order Details Dialog */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewing.orderNumber}</span>
                  <StatusBadge status={viewing.status} />
                </DialogTitle>
                <DialogDescription>
                  {customerMap.get(viewing.customerId)?.name} • {formatDate(viewing.orderDate)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {viewing.items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between rounded-lg border bg-slate-50 p-2.5">
                      <div>
                        <div className="font-semibold text-slate-900">{it.productName}</div>
                        <div className="text-[11px] text-slate-500">
                          {it.sku} • {it.qty} {it.uom} × {formatINR(it.rate)}
                          {it.discountPercent > 0 ? ` (-${it.discountPercent}%)` : ''}
                        </div>
                      </div>
                      <div className="font-bold text-slate-900 tabular-nums">{formatINR(it.totalAmount)}</div>
                    </div>
                  ))}
                </div>
                {viewing.notes && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                    <strong>Remarks:</strong> {viewing.notes}
                  </div>
                )}
                {viewing.invoiceNumber && (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900">
                    <span>ERP GST Invoice Generated</span>
                    <Badge variant="green">{viewing.invoiceNumber}</Badge>
                  </div>
                )}
                <div className="flex items-center justify-between rounded-lg bg-navy-900 p-3 text-white">
                  <span>Grand Total</span>
                  <span className="text-base font-bold tabular-nums">{formatINR(viewing.grandTotal)}</span>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Draft Order Confirmation */}
      <Dialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Draft {confirmDelete?.orderNumber}?</DialogTitle>
            <DialogDescription>This removes the unapproved Draft order from the system.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (confirmDelete) deleteDraftSalesOrder(confirmDelete.id)
                setConfirmDelete(null)
              }}
            >
              Delete Order
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
