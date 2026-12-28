import React, { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  FileEdit,
  FileMinus2,
  FilePlus2,
  FileText,
  Package,
  Plus,
  ShoppingBag,
  Truck,
  Users,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getInvoiceStatusComputed } from '@/lib/erp-engine'
import { formatDate, formatINR, formatINRCompact, formatNumber } from '@/lib/formatters'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'

export function DashboardPage() {
  const { state, can } = useERP()
  const navigate = useNavigate()

  const metrics = useMemo(() => {
    const activeOrders = state.salesOrders.filter((o) => o.status !== 'Cancelled')
    const draftOrders = activeOrders.filter((o) => o.status === 'Draft').length
    const approvedOrders = activeOrders.filter((o) => o.status === 'Approved').length
    const invoicedOrders = activeOrders.filter((o) => o.status === 'Invoiced').length

    const activeInvoices = state.salesInvoices.filter((i) => i.status !== 'Cancelled')
    const totalSalesValue = activeInvoices.reduce((s, i) => s + i.grandTotal, 0)
    const totalPurchaseValue = state.purchaseInvoices.reduce((s, p) => s + p.grandTotal, 0)
    const totalStockUnits = state.products.reduce((s, p) => s + p.currentStock, 0)
    const lowStockCount = state.products.filter((p) => p.currentStock <= p.minStockLevel).length
    const stockValue = state.products.reduce((s, p) => s + p.currentStock * p.purchasePrice, 0)

    return {
      totalOrders: activeOrders.length,
      draftOrders,
      approvedOrders,
      invoicedOrders,
      totalInvoices: activeInvoices.length,
      totalSalesValue,
      totalPurchases: state.purchaseInvoices.length,
      totalPurchaseValue,
      totalCreditNotes: state.creditNotes.length,
      totalDebitNotes: state.debitNotes.length,
      totalProducts: state.products.length,
      totalCustomers: state.customers.length,
      totalVendors: state.suppliers.length,
      totalStockUnits,
      lowStockCount,
      stockValue,
    }
  }, [state])

  const monthlyTrend = useMemo(() => {
    const map = new Map<string, { month: string; sales: number; purchases: number }>()
    const monthLabel = (iso: string) => {
      const [y, m] = iso.split('-')
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      return `${names[Number(m) - 1] || m} ${y.slice(2)}`
    }
    state.salesInvoices.forEach((inv) => {
      const key = inv.invoiceDate.slice(0, 7)
      const prev = map.get(key) || { month: monthLabel(inv.invoiceDate), sales: 0, purchases: 0 }
      prev.sales += inv.grandTotal
      map.set(key, prev)
    })
    state.purchaseInvoices.forEach((p) => {
      const key = p.billDate.slice(0, 7)
      const prev = map.get(key) || { month: monthLabel(p.billDate), sales: 0, purchases: 0 }
      prev.purchases += p.grandTotal
      map.set(key, prev)
    })
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => ({
        month: v.month,
        Sales: Math.round(v.sales),
        Purchases: Math.round(v.purchases),
      }))
  }, [state.salesInvoices, state.purchaseInvoices])

  const orderPipelineData = useMemo(
    () => [
      { stage: 'Draft', count: metrics.draftOrders },
      { stage: 'Approved', count: metrics.approvedOrders },
      { stage: 'Invoiced', count: metrics.invoicedOrders },
      { stage: 'Surgical Guides', count: state.surgicalGuides.length },
    ],
    [metrics, state.surgicalGuides.length]
  )

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const vendorMap = useMemo(() => new Map(state.suppliers.map((v) => [v.id, v])), [state.suppliers])

  const recentOrders = useMemo(
    () => [...state.salesOrders].sort((a, b) => b.orderDate.localeCompare(a.orderDate)).slice(0, 5),
    [state.salesOrders]
  )
  const recentInvoices = useMemo(
    () => [...state.salesInvoices].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)).slice(0, 5),
    [state.salesInvoices]
  )
  const recentPurchases = useMemo(
    () => [...state.purchaseInvoices].sort((a, b) => b.billDate.localeCompare(a.billDate)).slice(0, 5),
    [state.purchaseInvoices]
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Overview Dashboard"
        subtitle="Real-time summary across orders, invoices, surgical guides, purchases, inventory, and masters."
        actions={
          <div className="flex flex-wrap gap-2">
            {can('orders', 'add') && (
              <Button size="sm" onClick={() => navigate('/orders?new=1')}>
                <Plus className="h-4 w-4" /> New Order
              </Button>
            )}
            {can('purchases', 'add') && (
              <Button size="sm" variant="outline" onClick={() => navigate('/purchases?new=1')}>
                <ShoppingBag className="h-4 w-4" /> New Purchase
              </Button>
            )}
            {can('tally', 'view') && (
              <Button size="sm" variant="outline" onClick={() => navigate('/tally-report')}>
                Tally Export
              </Button>
            )}
          </div>
        }
      />

      {/* Order Pipeline & Financial Summary KPIs */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <MetricTile
          label="Total Orders"
          value={formatNumber(metrics.totalOrders)}
          sub="Active order book"
          icon={ClipboardList}
          tone="navy"
          onClick={() => navigate('/orders')}
        />
        <MetricTile
          label="Draft Orders"
          value={formatNumber(metrics.draftOrders)}
          sub="Awaiting review"
          icon={FileEdit}
          tone="amber"
          onClick={() => navigate('/orders')}
        />
        <MetricTile
          label="Approved Orders"
          value={formatNumber(metrics.approvedOrders)}
          sub="Ready to invoice"
          icon={CheckCircle2}
          tone="blue"
          onClick={() => navigate('/orders')}
        />
        <MetricTile
          label="Invoiced Orders"
          value={formatNumber(metrics.invoicedOrders)}
          sub="Locked & billed"
          icon={FileCheck2}
          tone="emerald"
          onClick={() => navigate('/orders')}
        />
        <MetricTile
          label="Total Invoices"
          value={formatNumber(metrics.totalInvoices)}
          sub={formatINRCompact(metrics.totalSalesValue)}
          icon={FileText}
          tone="navy"
          onClick={() => navigate('/invoices')}
        />
        <MetricTile
          label="Total Purchases"
          value={formatNumber(metrics.totalPurchases)}
          sub={formatINRCompact(metrics.totalPurchaseValue)}
          icon={ShoppingBag}
          tone="blue"
          onClick={() => navigate('/purchases')}
        />
      </div>

      {/* Notes, Masters & Stock Overview KPIs */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <MetricTile
          label="Credit Notes"
          value={formatNumber(metrics.totalCreditNotes)}
          sub="Returns & adjustments"
          icon={FileMinus2}
          tone="amber"
          onClick={() => navigate('/credit-notes')}
        />
        <MetricTile
          label="Debit Notes"
          value={formatNumber(metrics.totalDebitNotes)}
          sub="Vendor claims"
          icon={FilePlus2}
          tone="blue"
          onClick={() => navigate('/debit-notes')}
        />
        <MetricTile
          label="Total Products"
          value={formatNumber(metrics.totalProducts)}
          sub={`${state.productGroups.length} groups`}
          icon={Package}
          tone="navy"
          onClick={() => navigate('/products')}
        />
        <MetricTile
          label="Total Customers"
          value={formatNumber(metrics.totalCustomers)}
          sub="Clinics & dealers"
          icon={Users}
          tone="emerald"
          onClick={() => navigate('/customers')}
        />
        <MetricTile
          label="Total Vendors"
          value={formatNumber(metrics.totalVendors)}
          sub="Active suppliers"
          icon={Truck}
          tone="blue"
          onClick={() => navigate('/vendors')}
        />
        <MetricTile
          label="Stock Overview"
          value={`${formatNumber(metrics.totalStockUnits)} Units`}
          sub={`${formatINRCompact(metrics.stockValue)} • ${metrics.lowStockCount} low`}
          icon={Boxes}
          tone={metrics.lowStockCount > 0 ? 'amber' : 'emerald'}
          onClick={() => navigate('/stock-movement')}
        />
      </div>

      {/* Business Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sales vs Purchases Trend</CardTitle>
            <CardDescription>Monthly GST invoice revenue compared to vendor purchase inflows</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashSalesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#176FA5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#176FA5" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="dashPurchGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#80C34A" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#80C34A" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBF0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#718096' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#718096' }}
                  tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`}
                />
                <Tooltip formatter={(value) => formatINR(Number(value))} />
                <Area type="monotone" dataKey="Sales" stroke="#176FA5" fill="url(#dashSalesGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="Purchases" stroke="#80C34A" fill="url(#dashPurchGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Order Workflow Pipeline</CardTitle>
            <CardDescription>Orders across Draft, Approved, Invoiced & Surgical Guides</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orderPipelineData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBF0" />
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#718096' }} />
                <YAxis tick={{ fontSize: 11, fill: '#718096' }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#176FA5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders, Recent Invoices & Recent Purchases */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Recent Orders</CardTitle>
              <CardDescription>Latest Draft / Approved / Invoiced orders</CardDescription>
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
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((ord) => (
                  <tr
                    key={ord.id}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => navigate(`/orders?order=${ord.id}`)}
                  >
                    <td className="py-2 font-mono font-semibold text-navy-900">
                      <div>{ord.orderNumber}</div>
                      <div className="text-[10px] font-normal text-slate-400">{formatDate(ord.orderDate)}</div>
                    </td>
                    <td className="max-w-[130px] truncate py-2">{customerMap.get(ord.customerId)?.name}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatINR(ord.grandTotal)}</td>
                    <td className="py-2 text-right">
                      <StatusBadge status={ord.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Recent Invoices</CardTitle>
              <CardDescription>Latest customer & surgical guide bills</CardDescription>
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
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => navigate(`/invoices?view=${inv.id}`)}
                  >
                    <td className="py-2 font-mono font-semibold text-navy-900">
                      <div>{inv.invoiceNumber}</div>
                      <div className="text-[10px] font-normal text-slate-400">{formatDate(inv.invoiceDate)}</div>
                    </td>
                    <td className="max-w-[130px] truncate py-2">{customerMap.get(inv.customerId)?.name}</td>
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
          <CardHeader className="flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Recent Purchases</CardTitle>
              <CardDescription>Latest vendor stock-inward bills</CardDescription>
            </div>
            <Link to="/purchases" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
              All Purchases <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-medium">Purchase #</th>
                  <th className="py-2 text-left font-medium">Vendor</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPurchases.map((pur) => (
                  <tr
                    key={pur.id}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => navigate('/purchases')}
                  >
                    <td className="py-2 font-mono font-semibold text-navy-900">
                      <div>{pur.billNumber}</div>
                      <div className="text-[10px] font-normal text-slate-400">{formatDate(pur.billDate)}</div>
                    </td>
                    <td className="max-w-[130px] truncate py-2">{vendorMap.get(pur.supplierId)?.name}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatINR(pur.grandTotal)}</td>
                    <td className="py-2 text-right">
                      <StatusBadge status={pur.status} />
                    </td>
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

function MetricTile({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  onClick,
}: {
  label: string
  value: string
  sub: string
  icon: React.ComponentType<{ className?: string }>
  tone: 'navy' | 'blue' | 'emerald' | 'amber'
  onClick?: () => void
}) {
  const toneClasses = {
    navy: 'bg-brand-blue-tint text-brand-blue',
    blue: 'bg-brand-blue-light text-brand-blue',
    emerald: 'bg-brand-green-light text-brand-green-dark',
    amber: 'bg-amber-50 text-amber-700',
  }

  return (
    <Card onClick={onClick} className="cursor-pointer transition-all hover:border-brand-blue-border hover:shadow-card-hover">
      <CardContent className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-brand-text-secondary">{label}</div>
            <div className="mt-1 text-lg font-bold tracking-tight text-brand-text tabular-nums">{value}</div>
          </div>
          <div className={`shrink-0 rounded-lg p-2 ${toneClasses[tone]}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-1 truncate text-[11px] text-brand-text-secondary">{sub}</div>
      </CardContent>
    </Card>
  )
}
