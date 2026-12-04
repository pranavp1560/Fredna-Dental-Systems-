import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Clock,
  IndianRupee,
  Package,
  ShoppingCart,
  TrendingUp,
  Truck,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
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
  round2,
  TODAY_ISO,
} from '@/lib/erp-engine'
import { addDaysISO, formatDate, formatINR, formatINRCompact, formatNumber } from '@/lib/formatters'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'

type DatePreset = 'today' | 'week' | 'month' | 'quarter' | 'custom'

const CHART_COLORS = ['#1E3A8A', '#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#6366F1', '#EC4899', '#64748B']

export function DashboardPage() {
  const { state } = useERP()
  const navigate = useNavigate()

  const [preset, setPreset] = useState<DatePreset>('month')
  const [customFrom, setCustomFrom] = useState(addDaysISO(TODAY_ISO, -30))
  const [customTo, setCustomTo] = useState(TODAY_ISO)

  const dateRange = useMemo(() => {
    if (preset === 'today') return { from: TODAY_ISO, to: TODAY_ISO, label: 'Today' }
    if (preset === 'week') return { from: addDaysISO(TODAY_ISO, -7), to: TODAY_ISO, label: 'This Week' }
    if (preset === 'month') return { from: addDaysISO(TODAY_ISO, -30), to: TODAY_ISO, label: 'This Month (30d)' }
    if (preset === 'quarter') return { from: addDaysISO(TODAY_ISO, -90), to: TODAY_ISO, label: 'This Quarter (90d)' }
    return { from: customFrom, to: customTo, label: `${formatDate(customFrom)} – ${formatDate(customTo)}` }
  }, [preset, customFrom, customTo])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])

  const metrics = useMemo(() => {
    const inRange = (d: string) => d >= dateRange.from && d <= dateRange.to

    const todaySales = state.salesInvoices
      .filter((i) => i.status !== 'Cancelled' && i.invoiceDate === TODAY_ISO)
      .reduce((s, i) => s + i.grandTotal, 0)

    const periodInvoices = state.salesInvoices.filter((i) => i.status !== 'Cancelled' && inRange(i.invoiceDate))
    const periodSales = periodInvoices.reduce((s, i) => s + i.grandTotal, 0)

    const totalOutstanding = state.salesInvoices
      .filter((i) => i.status !== 'Cancelled')
      .reduce((s, i) => s + getInvoiceOutstanding(i), 0)

    const totalStockValue = state.products.reduce((s, p) => s + p.currentStock * p.purchasePrice, 0)

    const periodOrders = state.salesOrders.filter((o) => inRange(o.orderDate) && o.status !== 'Cancelled')
    const pendingDispatch = state.salesOrders.filter(
      (o) => o.status === 'Confirmed' || o.status === 'Processing'
    ).length

    const nearExpiryBatches = state.batches.filter((b) => {
      if (b.qtyAvailable <= 0) return false
      const st = getExpiryStatus(b.expiryDate).status
      return st === 'Expired' || st === 'Expiring in 30 Days' || st === 'Expiring in 60 Days' || st === 'Expiring in 90 Days'
    })
    const nearExpiryQty = nearExpiryBatches.reduce((s, b) => s + b.qtyAvailable, 0)

    const periodTaxable = periodInvoices.reduce((s, i) => s + i.taxableAmount, 0)
    const periodCogs = periodInvoices.reduce((sum, inv) => {
      return (
        sum +
        inv.items.reduce((isum, it) => {
          const p = productMap.get(it.productId)
          return isum + (p ? p.purchasePrice * it.qty : it.taxableAmount * 0.65)
        }, 0)
      )
    }, 0)
    const periodGrossProfit = round2(periodTaxable - periodCogs)

    return {
      todaySales,
      periodSales,
      totalOutstanding,
      totalStockValue,
      totalOrders: periodOrders.length,
      pendingDispatch,
      nearExpiryCount: nearExpiryBatches.length,
      nearExpiryQty,
      periodGrossProfit,
      periodInvoices,
    }
  }, [state, dateRange, productMap])

  // Charts Data
  const salesVsPurchaseTrend = useMemo(() => {
    // Group by week/bucket inside dateRange or last 6 buckets
    const buckets: Array<{ label: string; from: string; to: string }> = []
    if (preset === 'today') {
      buckets.push({ label: 'Today', from: TODAY_ISO, to: TODAY_ISO })
    } else if (preset === 'week') {
      for (let i = 6; i >= 0; i--) {
        const d = addDaysISO(TODAY_ISO, -i)
        buckets.push({ label: d.slice(5), from: d, to: d })
      }
    } else {
      const span = preset === 'quarter' ? 90 : 30
      const step = Math.max(1, Math.floor(span / 6))
      for (let i = 5; i >= 0; i--) {
        const to = addDaysISO(dateRange.to, -i * step)
        const from = addDaysISO(to, -(step - 1))
        buckets.push({ label: `${from.slice(5)}`, from, to })
      }
    }

    return buckets.map((b) => {
      const sales = state.salesInvoices
        .filter((i) => i.status !== 'Cancelled' && i.invoiceDate >= b.from && i.invoiceDate <= b.to)
        .reduce((s, i) => s + i.grandTotal, 0)
      const purchase = state.purchaseInvoices
        .filter((p) => p.billDate >= b.from && p.billDate <= b.to)
        .reduce((s, p) => s + p.grandTotal, 0)
      const collections = state.receipts
        .filter((r) => r.date >= b.from && r.date <= b.to)
        .reduce((s, r) => s + r.amountReceived, 0)

      return {
        period: b.label,
        sales: Math.round(sales),
        purchase: Math.round(purchase),
        collections: Math.round(collections),
      }
    })
  }, [state.salesInvoices, state.purchaseInvoices, state.receipts, preset, dateRange])

  const top10Products = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; qty: number }>()
    metrics.periodInvoices.forEach((inv) => {
      inv.items.forEach((it) => {
        const prev = map.get(it.productId) || {
          name: it.productName.length > 26 ? `${it.productName.slice(0, 26)}…` : it.productName,
          revenue: 0,
          qty: 0,
        }
        prev.revenue += it.totalAmount
        prev.qty += it.qty
        map.set(it.productId, prev)
      })
    })
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)
  }, [metrics.periodInvoices])

  const stockByCategory = useMemo(() => {
    const map = new Map<string, number>()
    state.products.forEach((p) => {
      const val = p.currentStock * p.purchasePrice
      map.set(p.category, (map.get(p.category) || 0) + val)
    })
    return Array.from(map.entries()).map(([name, value]) => ({
      name,
      value: Math.round(value),
    }))
  }, [state.products])

  // Dashboard 5 tables
  const recentInvoices = state.salesInvoices.slice(0, 6)
  const pendingPayments = useMemo(
    () =>
      state.salesInvoices
        .filter((i) => i.status !== 'Cancelled' && getInvoiceOutstanding(i) > 0)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
    [state.salesInvoices]
  )
  const recentOrders = state.salesOrders.slice(0, 6)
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="Executive Operations Dashboard"
        subtitle={`Real-time dental distribution overview • Active Range: ${dateRange.label}`}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['today', 'Today'],
                ['week', 'This Week'],
                ['month', 'This Month'],
                ['quarter', 'This Quarter'],
                ['custom', 'Custom'],
              ] as Array<[DatePreset, string]>
            ).map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={preset === key ? 'default' : 'outline'}
                onClick={() => setPreset(key)}
              >
                {key === 'custom' && <Calendar className="h-3.5 w-3.5" />}
                {label}
              </Button>
            ))}
            {preset === 'custom' && (
              <div className="flex items-center gap-1.5 ml-1">
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-8 w-36 text-xs"
                />
                <span className="text-xs text-slate-400">to</span>
                <Input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 w-36 text-xs"
                />
              </div>
            )}
          </div>
        }
      />

      {/* Quick Action Bar for Live Demo */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5">
        <div className="text-xs text-navy-900">
          <span className="font-semibold">Quick Workflow Shortcuts:</span> Jump straight into order creation, GST invoicing, payment collection, or Tally reports.
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="accent" onClick={() => navigate('/sales/orders?new=1')}>
            + New Sales Order
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/sales/invoices?new=1')}>
            + New GST Invoice
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/accounts/receipts')}>
            Record Payment
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/reports/tally-export')}>
            Tally Export
          </Button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Today's Sales"
          value={formatINRCompact(metrics.todaySales)}
          sub={`${state.salesInvoices.filter((i) => i.invoiceDate === TODAY_ISO && i.status !== 'Cancelled').length} invoices today`}
          icon={IndianRupee}
          tone="blue"
          onClick={() => navigate('/sales/invoices')}
        />
        <KPICard
          title={preset === 'month' ? 'Monthly Sales' : `Sales (${dateRange.label})`}
          value={formatINRCompact(metrics.periodSales)}
          sub={`${metrics.periodInvoices.length} GST invoices in range`}
          icon={TrendingUp}
          tone="navy"
          onClick={() => navigate('/reports/sales')}
        />
        <KPICard
          title="Total Outstanding"
          value={formatINRCompact(metrics.totalOutstanding)}
          sub={`${pendingPayments.length}+ pending/overdue bills`}
          icon={Clock}
          tone="red"
          onClick={() => navigate('/accounts/receivables')}
        />
        <KPICard
          title="Total Stock Value"
          value={formatINRCompact(metrics.totalStockValue)}
          sub={`${state.products.length} active dental SKUs`}
          icon={Package}
          tone="emerald"
          onClick={() => navigate('/inventory/stock')}
        />
        <KPICard
          title={`Total Orders (${dateRange.label})`}
          value={formatNumber(metrics.totalOrders)}
          sub={`${state.salesOrders.length} cumulative demo orders`}
          icon={ShoppingCart}
          tone="blue"
          onClick={() => navigate('/sales/orders')}
        />
        <KPICard
          title="Pending Dispatch"
          value={formatNumber(metrics.pendingDispatch)}
          sub="Confirmed / Processing orders ready"
          icon={Truck}
          tone="orange"
          onClick={() => navigate('/sales/dispatch')}
        />
        <KPICard
          title="Near Expiry Stock"
          value={`${metrics.nearExpiryCount} Batches`}
          sub={`${metrics.nearExpiryQty} units expired or ≤90 days`}
          icon={AlertTriangle}
          tone="orange"
          onClick={() => navigate('/inventory/batches')}
        />
        <KPICard
          title={preset === 'month' ? 'Monthly Gross Profit' : `Gross Profit (${dateRange.label})`}
          value={formatINRCompact(metrics.periodGrossProfit)}
          sub="Net Sales minus FIFO/Standard COGS"
          icon={TrendingUp}
          tone="emerald"
          onClick={() => navigate('/reports/profit-loss')}
        />
      </div>

      {/* Charts Row 1: Monthly Sales Trend + Sales vs Purchase */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sales Revenue Trend</CardTitle>
            <CardDescription>Invoice value trend across selected period ({dateRange.label})</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesVsPurchaseTrend} margin={{ top: 8, right: 22, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Area type="monotone" dataKey="sales" name="Sales (₹)" stroke="#1E3A8A" strokeWidth={2} fill="url(#salesGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales vs Purchase Comparison</CardTitle>
            <CardDescription>Billed sales revenue compared against procurement bills</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesVsPurchaseTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="sales" name="Sales" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchase" name="Purchase" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: Payment Collection Trend + Stock by Category + Top 10 Selling Products */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Payment Collection Trend</CardTitle>
            <CardDescription>Receipts collected across cash, UPI & bank</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={salesVsPurchaseTrend} margin={{ top: 8, right: 22, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Line type="monotone" dataKey="collections" name="Collected (₹)" stroke="#16A34A" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stock Value by Category</CardTitle>
            <CardDescription>Valuation across 8 dental product lines</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stockByCategory}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={2}
                >
                  {stockByCategory.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top 10 Selling Products</CardTitle>
            <CardDescription>Ranked by invoice value ({dateRange.label})</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top10Products} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 9.5 }} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Bar dataKey="revenue" name="Sales Value" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Dashboard Tables Row 1: Recent Invoices & Pending Customer Payments */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Sales Invoices</CardTitle>
              <CardDescription>Latest GST invoices issued</CardDescription>
            </div>
            <Link to="/sales/invoices" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
              View All <ArrowUpRight className="h-3.5 w-3.5" />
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
                  <tr key={inv.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/sales/invoices?view=${inv.id}`)}>
                    <td className="py-2 font-medium text-navy-900">{inv.invoiceNumber}</td>
                    <td className="py-2 max-w-[170px] truncate">{customerMap.get(inv.customerId)?.name}</td>
                    <td className="py-2 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatINR(inv.grandTotal)}</td>
                    <td className="py-2 text-right">
                      <StatusBadge status={getInvoiceStatusComputed(inv)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Customer Payments</CardTitle>
              <CardDescription>Unpaid & overdue invoices prioritized by due date</CardDescription>
            </div>
            <Link to="/accounts/receivables" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
              Receivables <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-medium">Invoice #</th>
                  <th className="py-2 text-left font-medium">Customer</th>
                  <th className="py-2 text-left font-medium">Due Date</th>
                  <th className="py-2 text-right font-medium">Balance Due</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingPayments.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/accounts/receipts?customer=${inv.customerId}`)}>
                    <td className="py-2 font-medium text-navy-900">{inv.invoiceNumber}</td>
                    <td className="py-2 max-w-[170px] truncate">{customerMap.get(inv.customerId)?.name}</td>
                    <td className="py-2 text-slate-500">{formatDate(inv.dueDate)}</td>
                    <td className="py-2 text-right font-semibold text-red-600 tabular-nums">
                      {formatINR(getInvoiceOutstanding(inv))}
                    </td>
                    <td className="py-2 text-right">
                      <StatusBadge status={getInvoiceStatusComputed(inv)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Dashboard Tables Row 2: Recent Orders, Low Stock, Near Expiry */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Orders</CardTitle>
              <CardDescription>Latest clinic & dealer orders</CardDescription>
            </div>
            <Link to="/sales/orders" className="text-xs font-medium text-blue-600 hover:underline">
              All Orders
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentOrders.map((ord) => (
              <div
                key={ord.id}
                onClick={() => navigate(`/sales/orders?order=${ord.id}`)}
                className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <div className="font-semibold text-slate-900">{ord.orderNumber}</div>
                  <div className="truncate text-[11px] text-slate-500">{customerMap.get(ord.customerId)?.name}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-medium tabular-nums">{formatINR(ord.grandTotal)}</div>
                  <StatusBadge status={ord.status} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Low Stock Products</CardTitle>
              <CardDescription>Below minimum reorder threshold</CardDescription>
            </div>
            <Link to="/inventory/stock" className="text-xs font-medium text-blue-600 hover:underline">
              Stock Overview
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {lowStockProducts.map((p) => {
              const m = getProductStockMetrics(p, state.batches)
              return (
                <div
                  key={p.id}
                  onClick={() => navigate(`/inventory/products/${p.id}`)}
                  className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {p.sku} • Min: {p.minStockLevel} {p.uom}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-red-600 tabular-nums">
                      {p.currentStock} {p.uom}
                    </div>
                    <StatusBadge status={m.stockStatus} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Near Expiry Products</CardTitle>
              <CardDescription>FEFO priority & expired batch alerts</CardDescription>
            </div>
            <Link to="/inventory/batches" className="text-xs font-medium text-blue-600 hover:underline">
              Batch Tracker
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {nearExpiryBatches.map((b) => {
              const p = productMap.get(b.productId)
              const exp = getExpiryStatus(b.expiryDate)
              return (
                <div
                  key={b.id}
                  onClick={() => navigate('/inventory/batches')}
                  className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-semibold text-slate-900">{p?.name || b.productId}</div>
                    <div className="text-[11px] text-slate-500">
                      Batch {b.batchNumber} • Exp: {formatDate(b.expiryDate)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-medium tabular-nums">{b.qtyAvailable} units</div>
                    <StatusBadge status={exp.status} />
                  </div>
                </div>
              )
            })}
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
  tone: 'navy' | 'blue' | 'emerald' | 'orange' | 'red'
  onClick?: () => void
}) {
  const toneStyles = {
    navy: 'bg-navy-900/10 text-navy-900',
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
  }

  return (
    <Card onClick={onClick} className="cursor-pointer transition-all hover:border-blue-300 hover:shadow-sm">
      <CardContent className="flex items-start justify-between p-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">{title}</div>
          <div className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</div>
          <div className="text-[11px] text-slate-500">{sub}</div>
        </div>
        <div className={`rounded-lg p-2.5 ${toneStyles[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  )
}
