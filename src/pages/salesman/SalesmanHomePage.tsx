import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
  IndianRupee,
  PlusCircle,
  ShoppingBag,
  Users,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, formatINRCompact, toISODate } from '@/lib/formatters'
import { StatusBadge } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'

export function SalesmanHomePage() {
  const { state, activeUser, getScopedSalesmanCustomers, getScopedSalesmanOrders } = useERP()
  const navigate = useNavigate()

  const today = toISODate()
  const assignedCustomers = getScopedSalesmanCustomers()
  const myOrders = getScopedSalesmanOrders()
  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const stats = useMemo(() => {
    const active = myOrders.filter((o) => o.status !== 'Cancelled')
    const todays = active.filter((o) => o.orderDate === today)
    return {
      todayOrders: todays.length,
      todaySales: todays.reduce((s, o) => s + o.grandTotal, 0),
      totalOrders: active.length,
      pendingOrders: active.filter((o) => o.status === 'Draft').length,
      approvedOrders: active.filter((o) => o.status === 'Approved').length,
      invoicedOrders: active.filter((o) => o.status === 'Invoiced').length,
    }
  }, [myOrders, today])

  const recentOrders = useMemo(
    () =>
      [...myOrders]
        .sort((a, b) => b.orderDate.localeCompare(a.orderDate) || b.orderNumber.localeCompare(a.orderNumber))
        .slice(0, 6),
    [myOrders]
  )

  return (
    <div className="space-y-4">
      {/* Welcome & Primary CTA Hero Card */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 p-5 text-white shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">
              {activeUser?.employeeId || 'Field Sales'} • {activeUser?.department}
            </div>
            <h1 className="mt-1 text-xl font-bold leading-tight">
              Welcome, {activeUser?.name}
            </h1>
            <p className="mt-1 text-xs text-blue-100">
              Managing {assignedCustomers.length} assigned dental clinics & dealers
            </p>
          </div>
          <div className="rounded-xl bg-white/15 px-2.5 py-1.5 text-center backdrop-blur-sm">
            <div className="text-[10px] text-blue-100">Today</div>
            <div className="text-xs font-bold">{formatDate(today)}</div>
          </div>
        </div>

        <Button
          onClick={() => navigate('/salesman/new-order')}
          className="mt-4 h-11 w-full rounded-xl bg-white text-sm font-bold text-blue-700 shadow hover:bg-blue-50"
        >
          <PlusCircle className="h-4.5 w-4.5" /> Create New Order
        </Button>
      </div>

      {/* KPI Grid (Mobile-First 2x3 Cards) */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Today&apos;s Orders</span>
            <ShoppingBag className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{stats.todayOrders}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Today&apos;s Sales</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatINRCompact(stats.todaySales)}
          </div>
        </div>

        <div
          onClick={() => navigate('/salesman/orders')}
          className="cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs active:bg-slate-50"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Orders</span>
            <Users className="h-4 w-4 text-navy-900" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{stats.totalOrders}</div>
        </div>

        <div
          onClick={() => navigate('/salesman/orders?status=Draft')}
          className="cursor-pointer rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 shadow-2xs active:bg-amber-50"
        >
          <div className="flex items-center justify-between text-xs text-amber-800">
            <span>Pending (Draft)</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-800 tabular-nums">{stats.pendingOrders}</div>
        </div>

        <div
          onClick={() => navigate('/salesman/orders?status=Approved')}
          className="cursor-pointer rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 shadow-2xs active:bg-blue-50"
        >
          <div className="flex items-center justify-between text-xs text-blue-800">
            <span>Approved Orders</span>
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-blue-800 tabular-nums">{stats.approvedOrders}</div>
        </div>

        <div
          onClick={() => navigate('/salesman/orders?status=Invoiced')}
          className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 shadow-2xs active:bg-emerald-50"
        >
          <div className="flex items-center justify-between text-xs text-emerald-800">
            <span>Invoiced Orders</span>
            <FileCheck2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-800 tabular-nums">{stats.invoicedOrders}</div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Recent Orders</h2>
            <p className="text-[11px] text-slate-500">Live status synchronized with Fredna ERP</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/salesman/orders')}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            View All →
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No orders created yet. Tap <strong>Create New Order</strong> above to start.
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentOrders.map((ord) => {
              const cust = customerMap.get(ord.customerId)
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => navigate(`/salesman/orders?order=${ord.id}`)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-left transition-colors hover:border-blue-200 hover:bg-blue-50/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-900">{ord.orderNumber}</span>
                      <StatusBadge status={ord.status} />
                    </div>
                    <div className="mt-1 truncate text-xs font-medium text-slate-800">
                      {cust?.name || 'Customer'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {formatDate(ord.orderDate)} • {ord.items.length} item{ord.items.length === 1 ? '' : 's'}
                      {ord.invoiceNumber ? ` • Inv ${ord.invoiceNumber}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900 tabular-nums">{formatINR(ord.grandTotal)}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
