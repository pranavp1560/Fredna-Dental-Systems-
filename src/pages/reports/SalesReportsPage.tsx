import { useMemo, useState } from 'react'
import { Download, Printer, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { round2 } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function SalesReportsPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('by-product')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])
  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const activeInvoices = useMemo(
    () =>
      state.salesInvoices.filter(
        (i) => i.status !== 'Cancelled' && i.invoiceDate >= fromDate && i.invoiceDate <= toDate
      ),
    [state.salesInvoices, fromDate, toDate]
  )

  const summary = useMemo(() => {
    const gross = activeInvoices.reduce((s, i) => s + i.grandTotal, 0)
    const taxable = activeInvoices.reduce((s, i) => s + i.taxableAmount, 0)
    const gst = activeInvoices.reduce((s, i) => s + i.cgstTotal + i.sgstTotal + i.igstTotal, 0)
    const cogs = activeInvoices.reduce(
      (s, inv) =>
        s +
        inv.items.reduce((is, it) => {
          const p = productMap.get(it.productId)
          return is + (p ? p.purchasePrice * it.qty : it.taxableAmount * 0.65)
        }, 0),
      0
    )
    return { gross: round2(gross), taxable: round2(taxable), gst: round2(gst), profit: round2(taxable - cogs) }
  }, [activeInvoices, productMap])

  const q = search.trim().toLowerCase()

  const byProduct = useMemo(() => {
    const map = new Map<
      string,
      { id: string; sku: string; name: string; category: string; qty: number; taxable: number; total: number; profit: number }
    >()
    activeInvoices.forEach((inv) => {
      inv.items.forEach((it) => {
        const p = productMap.get(it.productId)
        const prev = map.get(it.productId) || {
          id: it.productId,
          sku: it.sku,
          name: it.productName,
          category: p?.category || '-',
          qty: 0,
          taxable: 0,
          total: 0,
          profit: 0,
        }
        const cost = (p?.purchasePrice || it.rate * 0.65) * it.qty
        prev.qty += it.qty
        prev.taxable = round2(prev.taxable + it.taxableAmount)
        prev.total = round2(prev.total + it.totalAmount)
        prev.profit = round2(prev.profit + it.taxableAmount - cost)
        map.set(it.productId, prev)
      })
    })
    return Array.from(map.values())
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q))
      .sort((a, b) => b.total - a.total)
  }, [activeInvoices, productMap, q])

  const byCustomer = useMemo(() => {
    const map = new Map<string, { id: string; name: string; type: string; invoices: number; taxable: number; total: number }>()
    activeInvoices.forEach((inv) => {
      const c = customerMap.get(inv.customerId)
      const prev = map.get(inv.customerId) || {
        id: inv.customerId,
        name: c?.name || inv.customerId,
        type: c?.type || '-',
        invoices: 0,
        taxable: 0,
        total: 0,
      }
      prev.invoices += 1
      prev.taxable = round2(prev.taxable + inv.taxableAmount)
      prev.total = round2(prev.total + inv.grandTotal)
      map.set(inv.customerId, prev)
    })
    return Array.from(map.values())
      .filter((r) => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => b.total - a.total)
  }, [activeInvoices, customerMap, q])

  const byCategory = useMemo(() => {
    const map = new Map<string, { id: string; category: string; qty: number; taxable: number; total: number }>()
    activeInvoices.forEach((inv) => {
      inv.items.forEach((it) => {
        const cat = productMap.get(it.productId)?.category || 'Other'
        const prev = map.get(cat) || { id: cat, category: cat, qty: 0, taxable: 0, total: 0 }
        prev.qty += it.qty
        prev.taxable = round2(prev.taxable + it.taxableAmount)
        prev.total = round2(prev.total + it.totalAmount)
        map.set(cat, prev)
      })
    })
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [activeInvoices, productMap])

  const bySalesperson = useMemo(() => {
    const map = new Map<string, { id: string; name: string; invoices: number; total: number; collected: number }>()
    activeInvoices.forEach((inv) => {
      const sp = inv.salesperson || 'Unassigned'
      const prev = map.get(sp) || { id: sp, name: sp, invoices: 0, total: 0, collected: 0 }
      prev.invoices += 1
      prev.total = round2(prev.total + inv.grandTotal)
      prev.collected = round2(prev.collected + inv.paidAmount)
      map.set(sp, prev)
    })
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [activeInvoices])

  const byDate = useMemo(() => {
    const map = new Map<string, { id: string; date: string; invoices: number; taxable: number; total: number }>()
    activeInvoices.forEach((inv) => {
      const prev = map.get(inv.invoiceDate) || { id: inv.invoiceDate, date: inv.invoiceDate, invoices: 0, taxable: 0, total: 0 }
      prev.invoices += 1
      prev.taxable = round2(prev.taxable + inv.taxableAmount)
      prev.total = round2(prev.total + inv.grandTotal)
      map.set(inv.invoiceDate, prev)
    })
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date))
  }, [activeInvoices])

  const handleExport = () => {
    const dataMap: Record<string, Record<string, unknown>[]> = {
      'by-product': byProduct,
      'by-customer': byCustomer,
      'by-category': byCategory,
      'by-salesperson': bySalesperson,
      'by-date': byDate,
    }
    exportToExcel(dataMap[tab] || byProduct, `fredna-sales-${tab}`, 'SalesReport')
    notify('Exported', 'Sales Report exported to Excel.')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales & Profitability Reports"
        subtitle="Analyze sales by Product, Customer, Category, Salesperson, Date & Gross Margin"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print Report
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Total Billed Sales</div><div className="mt-1 text-lg font-bold text-navy-900">{formatINR(summary.gross)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Taxable Value</div><div className="mt-1 text-lg font-bold">{formatINR(summary.taxable)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Total Output GST</div><div className="mt-1 text-lg font-bold">{formatINR(summary.gst)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Gross Profit</div><div className="mt-1 text-lg font-bold text-emerald-700">{formatINR(summary.profit)}</div></CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-white p-3 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product or customer..." className="pl-8" />
        </div>
        <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36" />
        <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36" />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="no-print">
          <TabsTrigger value="by-product">Sales by Product & Profit</TabsTrigger>
          <TabsTrigger value="by-customer">Sales by Customer</TabsTrigger>
          <TabsTrigger value="by-category">Sales by Category</TabsTrigger>
          <TabsTrigger value="by-salesperson">Salesperson Performance</TabsTrigger>
          <TabsTrigger value="by-date">Sales by Date</TabsTrigger>
        </TabsList>

        <TabsContent value="by-product">
          <DataTable
            data={byProduct}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
              { key: 'name', header: 'Product', sortValue: (r) => r.name, render: (r) => r.name },
              { key: 'cat', header: 'Category', render: (r) => r.category },
              { key: 'qty', header: 'Qty Sold', align: 'right', sortValue: (r) => r.qty, render: (r) => r.qty },
              { key: 'tax', header: 'Taxable', align: 'right', render: (r) => formatINR(r.taxable) },
              { key: 'tot', header: 'Sales Total', align: 'right', sortValue: (r) => r.total, render: (r) => <span className="font-semibold">{formatINR(r.total)}</span> },
              { key: 'prof', header: 'Gross Profit', align: 'right', sortValue: (r) => r.profit, render: (r) => <span className="font-semibold text-emerald-700">{formatINR(r.profit)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="by-customer">
          <DataTable
            data={byCustomer}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'name', header: 'Customer', sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
              { key: 'type', header: 'Segment', render: (r) => r.type },
              { key: 'inv', header: 'Invoices', align: 'right', sortValue: (r) => r.invoices, render: (r) => r.invoices },
              { key: 'tax', header: 'Taxable', align: 'right', render: (r) => formatINR(r.taxable) },
              { key: 'tot', header: 'Total Billed', align: 'right', sortValue: (r) => r.total, render: (r) => <span className="font-semibold">{formatINR(r.total)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="by-category">
          <DataTable
            data={byCategory}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'cat', header: 'Dental Category', render: (r) => <span className="font-semibold">{r.category}</span> },
              { key: 'qty', header: 'Units Sold', align: 'right', render: (r) => r.qty },
              { key: 'tax', header: 'Taxable Value', align: 'right', render: (r) => formatINR(r.taxable) },
              { key: 'tot', header: 'Total Revenue', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.total)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="by-salesperson">
          <DataTable
            data={bySalesperson}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'sp', header: 'Salesperson', render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: 'inv', header: 'Invoices', align: 'right', render: (r) => r.invoices },
              { key: 'tot', header: 'Billed Sales', align: 'right', render: (r) => formatINR(r.total) },
              { key: 'col', header: 'Collected', align: 'right', render: (r) => <span className="text-emerald-700 font-semibold">{formatINR(r.collected)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="by-date">
          <DataTable
            data={byDate}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'd', header: 'Invoice Date', sortValue: (r) => r.date, render: (r) => formatDate(r.date) },
              { key: 'inv', header: 'Invoices', align: 'right', render: (r) => r.invoices },
              { key: 'tax', header: 'Taxable', align: 'right', render: (r) => formatINR(r.taxable) },
              { key: 'tot', header: 'Total Billed', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.total)}</span> },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
