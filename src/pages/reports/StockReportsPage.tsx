import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getExpiryStatus, getProductStockMetrics } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function StockReportsPage() {
  const { state, notify } = useERP()
  const [tab, setTab] = useState('valuation')

  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])

  const valuationRows = useMemo(
    () =>
      state.products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        stock: p.currentStock,
        cost: p.purchasePrice,
        value: p.currentStock * p.purchasePrice,
        status: getProductStockMetrics(p, state.batches).stockStatus,
      })),
    [state.products, state.batches]
  )

  const lowStockRows = useMemo(
    () => state.products.filter((p) => p.currentStock <= p.minStockLevel),
    [state.products]
  )

  const expiryRows = useMemo(
    () =>
      state.batches
        .filter((b) => b.qtyAvailable > 0)
        .map((b) => ({
          ...b,
          productName: productMap.get(b.productId)?.name || b.productId,
          exp: getExpiryStatus(b.expiryDate),
        }))
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
    [state.batches, productMap]
  )

  const totalValuation = valuationRows.reduce((s, r) => s + r.value, 0)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inventory & Stock Reports"
        subtitle="Inventory Valuation, Stock Movement, Expiry Analysis & Low Stock Reorder Alerts"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const rows: object[] =
                  tab === 'expiry'
                    ? expiryRows
                    : tab === 'low'
                      ? lowStockRows
                      : tab === 'movement'
                        ? state.stockLedger
                        : valuationRows
                exportToExcel(rows, `fredna-stock-${tab}`, 'StockReport')
                notify('Exported', 'Stock Report exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Total Inventory Valuation</div><div className="mt-1 text-lg font-bold text-navy-900">{formatINR(totalValuation)}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Low / Critical Stock SKUs</div><div className="mt-1 text-lg font-bold text-red-600">{lowStockRows.length} SKUs</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-xs text-slate-500">Stock Movements Logged</div><div className="mt-1 text-lg font-bold">{state.stockLedger.length} Entries</div></CardContent></Card>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="no-print">
          <TabsTrigger value="valuation">Inventory Valuation</TabsTrigger>
          <TabsTrigger value="low">Low Stock Report ({lowStockRows.length})</TabsTrigger>
          <TabsTrigger value="expiry">Expiry Report ({expiryRows.length})</TabsTrigger>
          <TabsTrigger value="movement">Stock Movement ({state.stockLedger.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="valuation">
          <DataTable
            data={valuationRows}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
              { key: 'name', header: 'Product', sortValue: (r) => r.name, render: (r) => r.name },
              { key: 'cat', header: 'Category', render: (r) => r.category },
              { key: 'qty', header: 'Qty', align: 'right', sortValue: (r) => r.stock, render: (r) => r.stock },
              { key: 'cost', header: 'Cost', align: 'right', render: (r) => formatINR(r.cost) },
              { key: 'val', header: 'Stock Value', align: 'right', sortValue: (r) => r.value, render: (r) => <span className="font-semibold">{formatINR(r.value)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="low">
          <DataTable
            data={lowStockRows}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
              { key: 'name', header: 'Product', render: (r) => r.name },
              { key: 'min', header: 'Reorder Level', align: 'right', render: (r) => `${r.minStockLevel} ${r.uom}` },
              { key: 'cur', header: 'Current Stock', align: 'right', render: (r) => <span className="font-bold text-red-600">{r.currentStock} {r.uom}</span> },
              { key: 'st', header: 'Status', render: (r) => <StatusBadge status={getProductStockMetrics(r, state.batches).stockStatus} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="expiry">
          <DataTable
            data={expiryRows}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'b', header: 'Batch #', render: (r) => <span className="font-mono font-semibold">{r.batchNumber}</span> },
              { key: 'p', header: 'Product', render: (r) => r.productName },
              { key: 'e', header: 'Expiry Date', render: (r) => formatDate(r.expiryDate) },
              { key: 'q', header: 'Available', align: 'right', render: (r) => r.qtyAvailable },
              { key: 'st', header: 'Status', render: (r) => <StatusBadge status={r.exp.status} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="movement">
          <DataTable
            data={state.stockLedger}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'd', header: 'Date', render: (r) => formatDate(r.date) },
              { key: 'p', header: 'Product', render: (r) => productMap.get(r.productId)?.name || r.productId },
              { key: 't', header: 'Type', render: (r) => <StatusBadge status={r.type} /> },
              { key: 'ref', header: 'Reference', render: (r) => <span className="font-mono">{r.referenceNumber}</span> },
              { key: 'in', header: 'In', align: 'right', render: (r) => r.qtyIn || '-' },
              { key: 'out', header: 'Out', align: 'right', render: (r) => r.qtyOut || '-' },
              { key: 'bal', header: 'Balance', align: 'right', render: (r) => <span className="font-semibold">{r.runningBalance}</span> },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
