import React, { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  IndianRupee,
  Package,
  ShoppingCart,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useERP } from '@/store/ERPContext'
import {
  getExpiryStatus,
  getInvoiceOutstanding,
  getInvoiceStatusComputed,
  getProductStockMetrics,
  TODAY_ISO,
} from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, formatINRCompact, formatNumber } from '@/lib/formatters'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'

export function DashboardPage() {
  const { state } = useERP()
  const navigate = useNavigate()

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])

  const metrics = useMemo(() => {
    const activeInvoices = state.salesInvoices.filter((i) => i.status !== 'Cancelled')
    const totalSales = activeInvoices.reduce((s, i) => s + i.grandTotal, 0)
    const totalOrders = state.salesOrders.filter((o) => o.status !== 'Cancelled').length
    const totalOutstanding = activeInvoices.reduce((s, i) => s + getInvoiceOutstanding(i), 0)
    const totalStockUnits = state.products.reduce((s, p) => s + p.currentStock, 0)
    const totalStockValue = state.products.reduce((s, p) => s + p.currentStock * p.purchasePrice, 0)

    return {
      totalSales,
      invoiceCount: activeInvoices.length,
      totalOrders,
      pendingOrders: state.salesOrders.filter((o) => o.status !== 'Completed' && o.status !== 'Invoiced' && o.status !== 'Cancelled').length,
      totalOutstanding,
      totalStockUnits,
      totalStockValue,
    }
  }, [state])

  // Monthly / Weekly Sales Chart (6 clean intervals over last 30-90 days)
  const monthlySalesChart = useMemo(() => {
    const buckets: Array<{ label: string; from: string; to: string }> = []
    for (let i = 5; i >= 0; i--) {
      const to = addDaysISO(TODAY_ISO, -i * 14)
      const from = addDaysISO(to, -13)
      buckets.push({ label: formatDate(to), from, to })
    }
    return buckets.map((b) => {
      const sales = state.salesInvoices
        .filter((i) => i.status !== 'Cancelled' && i.invoiceDate >= b.from && i.invoiceDate <= b.to)
        .reduce((s, i) => s + i.grandTotal, 0)
      return { period: b.label, sales: Math.round(sales) }
    })
  }, [state.salesInvoices])

  const lowStockProducts = useMemo(
    () =>
      state.products
        .filter((p) => p.currentStock <= p.minStockLevel)
        .sort((a, b) => a.currentStock - b.currentStock)
        .slice(0, 6),
    [state.products]
  )

  const nearExpiryBatches = useMemo(
    () =>
      state.batches
        .filter((b) => {
          if (b.qtyAvailable <= 0) return false
          const st = getExpiryStatus(b.expiryDate).status
          return st !== 'Good Stock' && st !== 'No Expiry'
        })
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
        .slice(0, 6),
    [state.batches]
  )

  const recentInvoices = state.salesInvoices.slice(0, 6)
  const recentOrders = state.salesOrders.slice(0, 6)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fredna Dental Systems — ERP Dashboard"
        subtitle="Unified overview of dental inventory, customer orders, GST billing, and outstanding payments"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="accent" onClick={() => navigate('/orders?new=1')}>
              + New Order
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/invoices?new=1')}>
              + Create GST Invoice
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/customers?pay=1')}>
              Record Payment
            </Button>
          </div>
        }
      />

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Total Sales"
          value={formatINRCompact(metrics.totalSales)}
          sub={`${metrics.invoiceCount} GST invoices issued`}
          icon={IndianRupee}
          tone="navy"
          onClick={() => navigate('/invoices')}
        />
        <KPICard
          title="Total Orders"
          value={formatNumber(metrics.totalOrders)}
          sub={`${metrics.pendingOrders} pending fulfilment`}
          icon={ShoppingCart}
          tone="blue"
          onClick={() => navigate('/orders')}
        />
        <KPICard
          title="Total Outstanding"
          value={formatINRCompact(metrics.totalOutstanding)}
          sub="Receivable across dental clinics"
          icon={Clock}
          tone="red"
          onClick={() => navigate('/customers')}
        />
        <KPICard
          title="Total Stock"
          value={`${formatNumber(metrics.totalStockUnits)} Units`}
          sub={`Valuation: ${formatINRCompact(metrics.totalStockValue)} (${state.products.length} SKUs)`}
          icon={Package}
          tone="emerald"
          onClick={() => navigate('/products')}
        />
      </div>

      {/* Monthly Sales Chart + Low Stock & Near Expiry */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Monthly Sales Trend</CardTitle>
            <CardDescription>Billed GST sales performance across recent bi-weekly intervals</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySalesChart} margin={{ top: 10, right: 20, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Area type="monotone" dataKey="sales" name="Sales (₹)" stroke="#1E3A8A" strokeWidth={2.5} fill="url(#salesArea)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Low Stock Products</CardTitle>
              <CardDescription>Below reorder level</CardDescription>
            </div>
            <Link to="/products?tab=low" className="text-xs font-medium text-blue-600 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {lowStockProducts.map((p) => {
              const m = getProductStockMetrics(p, state.batches)
              return (
                <div
                  key={p.id}
                  onClick={() => navigate(`/products?q=${encodeURIComponent(p.sku)}`)}
                  className="flex items-center justify-between rounded-md border border-slate-100 px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">Min: {p.minStockLevel} {p.uom}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-red-600">{p.currentStock}</div>
                    <StatusBadge status={m.stockStatus} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Near Expiry Products
              </CardTitle>
              <CardDescription>Expired or expiring ≤90 days</CardDescription>
            </div>
            <Link to="/products?tab=expiry" className="text-xs font-medium text-blue-600 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {nearExpiryBatches.map((b) => {
              const p = productMap.get(b.productId)
              const exp = getExpiryStatus(b.expiryDate)
              return (
                <div
                  key={b.id}
                  onClick={() => navigate('/products?tab=expiry')}
                  className="flex items-center justify-between rounded-md border border-slate-100 px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-semibold text-slate-900">{p?.name || b.productId}</div>
                    <div className="text-[11px] text-slate-500">
                      Batch {b.batchNumber} • {formatDate(b.expiryDate)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={exp.status} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* Recent Invoices & Recent Orders */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Invoices</CardTitle>
              <CardDescription>Latest GST sales bills</CardDescription>
            </div>
            <Link to="/invoices" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
              All Invoices <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-medium">Invoice #</th>
                  <th className="py-2 text-left font-medium">Customer</th>
                  <th className="py-2 text-left font-medium">Date</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/invoices?view=${inv.id}`)}>
                    <td className="py-2 font-mono font-semibold text-navy-900">{inv.invoiceNumber}</td>
                    <td className="py-2 max-w-[180px] truncate">{customerMap.get(inv.customerId)?.name}</td>
                    <td className="py-2 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatINR(inv.grandTotal)}</td>
                    <td className="py-2 text-right"><StatusBadge status={getInvoiceStatusComputed(inv)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Orders</CardTitle>
              <CardDescription>Latest customer sales orders</CardDescription>
            </div>
            <Link to="/orders" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
              All Orders <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-medium">Order #</th>
                  <th className="py-2 text-left font-medium">Customer</th>
                  <th className="py-2 text-left font-medium">Date</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/orders?order=${ord.id}`)}>
                    <td className="py-2 font-mono font-semibold text-navy-900">{ord.orderNumber}</td>
                    <td className="py-2 max-w-[180px] truncate">{customerMap.get(ord.customerId)?.name}</td>
                    <td className="py-2 text-slate-500">{formatDate(ord.orderDate)}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatINR(ord.grandTotal)}</td>
                    <td className="py-2 text-right"><StatusBadge status={ord.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function KPICard({
  title,
  value,
  sub,
  icon: Icon,
  tone,
  onClick,
}: {
  title: string
  value: string
  sub: string
  icon: React.ComponentType<{ className?: string }>
  tone: 'navy' | 'blue' | 'emerald' | 'red'
  onClick?: () => void
}) {
  const toneStyles = {
    navy: 'bg-navy-900/10 text-navy-900',
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    red: 'bg-red-50 text-red-600',
  }

  return (
    <Card onClick={onClick} className="cursor-pointer transition-all hover:border-blue-300 hover:shadow-sm">
      <CardContent className="flex items-start justify-between p-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">{title}</div>
          <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</div>
          <div className="text-[11px] text-slate-500">{sub}</div>
        </div>
        <div className={`rounded-lg p-2.5 ${toneStyles[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  )
}
