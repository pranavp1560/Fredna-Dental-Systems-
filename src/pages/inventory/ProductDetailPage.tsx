import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Layers, Package, ShoppingBag, ShoppingCart } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getExpiryStatus, getProductStockMetrics } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state } = useERP()

  const product = state.products.find((p) => p.id === id)

  const batches = useMemo(() => state.batches.filter((b) => b.productId === id), [state.batches, id])
  const ledger = useMemo(() => state.stockLedger.filter((l) => l.productId === id), [state.stockLedger, id])
  const salesHistory = useMemo(
    () =>
      state.salesInvoices
        .filter((inv) => inv.items.some((it) => it.productId === id))
        .map((inv) => ({
          inv,
          item: inv.items.find((it) => it.productId === id)!,
          customer: state.customers.find((c) => c.id === inv.customerId)?.name || '-',
        })),
    [state.salesInvoices, state.customers, id]
  )
  const purchaseHistory = useMemo(
    () =>
      state.purchaseInvoices
        .filter((pi) => pi.items.some((it) => it.productId === id))
        .map((pi) => ({
          pi,
          item: pi.items.find((it) => it.productId === id)!,
          supplier: state.suppliers.find((s) => s.id === pi.supplierId)?.name || '-',
        })),
    [state.purchaseInvoices, state.suppliers, id]
  )

  if (!product) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate('/inventory/products')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Product Master
        </Button>
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">Product not found.</CardContent>
        </Card>
      </div>
    )
  }

  const metrics = getProductStockMetrics(product, state.batches)

  return (
    <div className="space-y-5">
      <PageHeader
        title={product.name}
        subtitle={`SKU: ${product.sku} • ${product.category} • Brand: ${product.brand} • HSN: ${product.hsnCode} (${product.gstRate}% GST)`}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/inventory/products')}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Product Master
          </Button>
        }
      />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Current On-Hand Stock</span>
              <Package className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {product.currentStock} {product.uom}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
              <span>Reserved: {product.reservedStock}</span>
              <StatusBadge status={metrics.stockStatus} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Inventory Valuation</span>
              <Layers className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{formatINR(metrics.stockValue)}</div>
            <div className="mt-1 text-[11px] text-slate-500">
              Purchase Cost: {formatINR(product.purchasePrice)} / {product.uom}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Selling Price & MRP</span>
              <ShoppingCart className="h-4 w-4 text-navy-700" />
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{formatINR(product.sellingPrice)}</div>
            <div className="mt-1 text-[11px] text-slate-500">MRP: {formatINR(product.mrp)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Billed Activity</span>
              <ShoppingBag className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{salesHistory.length} Sales</div>
            <div className="mt-1 text-[11px] text-slate-500">{purchaseHistory.length} Purchase Bills</div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="batches">
        <TabsList>
          <TabsTrigger value="batches">Current Batches ({batches.length})</TabsTrigger>
          <TabsTrigger value="ledger">Stock Ledger History ({ledger.length})</TabsTrigger>
          <TabsTrigger value="sales">Sales History ({salesHistory.length})</TabsTrigger>
          <TabsTrigger value="purchase">Purchase History ({purchaseHistory.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="batches">
          <Card>
            <CardHeader>
              <CardTitle>Batch & Expiry Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2 text-left">Batch #</th>
                    <th className="py-2 text-left">Mfg Date</th>
                    <th className="py-2 text-left">Expiry Date</th>
                    <th className="py-2 text-right">Received</th>
                    <th className="py-2 text-right">Available</th>
                    <th className="py-2 text-right">Cost</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 font-mono font-semibold">{b.batchNumber}</td>
                      <td className="py-2">{formatDate(b.mfgDate)}</td>
                      <td className="py-2">{formatDate(b.expiryDate)}</td>
                      <td className="py-2 text-right">{b.qtyReceived}</td>
                      <td className="py-2 text-right font-semibold">{b.qtyAvailable}</td>
                      <td className="py-2 text-right">{formatINR(b.purchaseCost)}</td>
                      <td className="py-2 text-right">
                        <StatusBadge status={getExpiryStatus(b.expiryDate).status} />
                      </td>
                    </tr>
                  ))}
                  {batches.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        Non-batch tracked accessory SKU.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card>
            <CardHeader>
              <CardTitle>Product Stock Ledger</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Type</th>
                    <th className="py-2 text-left">Reference</th>
                    <th className="py-2 text-right">In</th>
                    <th className="py-2 text-right">Out</th>
                    <th className="py-2 text-right">Balance</th>
                    <th className="py-2 text-left pl-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2">{formatDate(l.date)}</td>
                      <td className="py-2">
                        <StatusBadge status={l.type} />
                      </td>
                      <td className="py-2 font-mono">{l.referenceNumber}</td>
                      <td className="py-2 text-right text-emerald-700 font-medium">{l.qtyIn || '-'}</td>
                      <td className="py-2 text-right text-red-600 font-medium">{l.qtyOut || '-'}</td>
                      <td className="py-2 text-right font-bold">{l.runningBalance}</td>
                      <td className="py-2 pl-4 text-slate-500">{l.remarks}</td>
                    </tr>
                  ))}
                  {ledger.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No ledger movements logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sales">
          <Card>
            <CardHeader>
              <CardTitle>Sales Invoice History</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2 text-left">Invoice #</th>
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Customer</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesHistory.map(({ inv, item, customer }) => (
                    <tr key={inv.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate(`/sales/invoices?view=${inv.id}`)}>
                      <td className="py-2 font-medium text-blue-600">{inv.invoiceNumber}</td>
                      <td className="py-2">{formatDate(inv.invoiceDate)}</td>
                      <td className="py-2">{customer}</td>
                      <td className="py-2 text-right">{item.qty}</td>
                      <td className="py-2 text-right">{formatINR(item.rate)}</td>
                      <td className="py-2 text-right font-semibold">{formatINR(item.totalAmount)}</td>
                    </tr>
                  ))}
                  {salesHistory.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No sales history yet for this product.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="purchase">
          <Card>
            <CardHeader>
              <CardTitle>Purchase History</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2 text-left">Bill #</th>
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Supplier</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Purchase Rate</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseHistory.map(({ pi, item, supplier }) => (
                    <tr key={pi.id}>
                      <td className="py-2 font-medium">{pi.billNumber}</td>
                      <td className="py-2">{formatDate(pi.billDate)}</td>
                      <td className="py-2">{supplier}</td>
                      <td className="py-2 text-right">{item.qty}</td>
                      <td className="py-2 text-right">{formatINR(item.rate)}</td>
                      <td className="py-2 text-right font-semibold">{formatINR(item.totalAmount)}</td>
                    </tr>
                  ))}
                  {purchaseHistory.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No purchase bills recorded yet for this product.
                      </td>
                    </tr>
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
