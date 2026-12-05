import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, FileCode2, FileSpreadsheet, Printer } from 'lucide-react'
import * as XLSX from 'xlsx'
import { useERP } from '@/store/ERPContext'
import {
  computeAccountingReports,
  getAgeingBucket,
  getExpiryStatus,
  getInvoiceOutstanding,
  getProductStockMetrics,
  round2,
} from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function SimpleReportsPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')
  const [tab, setTab] = useState('sales')

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const supplierMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])
  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])

  const salesRows = useMemo(
    () =>
      state.salesInvoices.filter(
        (i) => i.status !== 'Cancelled' && i.invoiceDate >= fromDate && i.invoiceDate <= toDate
      ),
    [state.salesInvoices, fromDate, toDate]
  )

  const purchaseRows = useMemo(
    () => state.purchaseInvoices.filter((p) => p.billDate >= fromDate && p.billDate <= toDate),
    [state.purchaseInvoices, fromDate, toDate]
  )

  const stockRows = useMemo(
    () =>
      state.products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        stock: p.currentStock,
        cost: p.purchasePrice,
        value: round2(p.currentStock * p.purchasePrice),
        status: getProductStockMetrics(p, state.batches).stockStatus,
      })),
    [state.products, state.batches]
  )

  const expiryRows = useMemo(
    () =>
      state.batches
        .filter((b) => b.qtyAvailable > 0)
        .map((b) => ({
          id: b.id,
          batchNumber: b.batchNumber,
          productName: productMap.get(b.productId)?.name || b.productId,
          expiryDate: b.expiryDate,
          qtyAvailable: b.qtyAvailable,
          expStatus: getExpiryStatus(b.expiryDate).status,
        }))
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
    [state.batches, productMap]
  )

  const outstandingRows = useMemo(
    () =>
      state.salesInvoices
        .filter((i) => i.status !== 'Cancelled' && getInvoiceOutstanding(i) > 0)
        .map((i) => {
          const age = getAgeingBucket(i.invoiceDate)
          return {
            id: i.id,
            invoiceNumber: i.invoiceNumber,
            date: i.invoiceDate,
            dueDate: i.dueDate,
            customerName: customerMap.get(i.customerId)?.name || i.customerId,
            grandTotal: i.grandTotal,
            paidAmount: i.paidAmount,
            outstanding: getInvoiceOutstanding(i),
            bucket: age.bucket,
          }
        })
        .sort((a, b) => b.outstanding - a.outstanding),
    [state.salesInvoices, customerMap]
  )

  const accounting = useMemo(
    () => computeAccountingReports(state, fromDate, toDate),
    [state, fromDate, toDate]
  )

  const tbTotals = useMemo(
    () =>
      accounting.trialBalance.reduce(
        (acc, r) => ({
          openDr: round2(acc.openDr + r.openingDr),
          openCr: round2(acc.openCr + r.openingCr),
          perDr: round2(acc.perDr + r.periodDr),
          perCr: round2(acc.perCr + r.periodCr),
          closeDr: round2(acc.closeDr + r.closingDr),
          closeCr: round2(acc.closeCr + r.closingCr),
        }),
        { openDr: 0, openCr: 0, perDr: 0, perCr: 0, closeDr: 0, closeCr: 0 }
      ),
    [accounting.trialBalance]
  )

  // Tally-Style Day Book Rows
  const tallyVoucherRows = useMemo(() => {
    const list: Array<{ id: string; date: string; vNo: string; vType: string; ledger: string; debit: number; credit: number }> = []
    salesRows.forEach((i) =>
      list.push({
        id: `S-${i.id}`,
        date: i.invoiceDate,
        vNo: i.invoiceNumber,
        vType: 'Sales',
        ledger: customerMap.get(i.customerId)?.name || 'Customer',
        debit: i.grandTotal,
        credit: 0,
      })
    )
    state.receipts
      .filter((r) => r.date >= fromDate && r.date <= toDate)
      .forEach((r) =>
        list.push({
          id: `R-${r.id}`,
          date: r.date,
          vNo: r.receiptNumber,
          vType: 'Receipt',
          ledger: customerMap.get(r.customerId)?.name || 'Customer',
          debit: 0,
          credit: r.amountReceived,
        })
      )
    purchaseRows.forEach((p) =>
      list.push({
        id: `P-${p.id}`,
        date: p.billDate,
        vNo: p.billNumber,
        vType: 'Purchase',
        ledger: supplierMap.get(p.supplierId)?.name || 'Supplier',
        debit: 0,
        credit: p.grandTotal,
      })
    )
    return list.sort((a, b) => b.date.localeCompare(a.date))
  }, [salesRows, purchaseRows, state.receipts, customerMap, supplierMap, fromDate, toDate])

  const handleExportCurrentTab = () => {
    if (tab === 'sales') {
      exportToExcel(
        salesRows.map((i) => ({
          Invoice: i.invoiceNumber,
          Date: i.invoiceDate,
          Customer: customerMap.get(i.customerId)?.name,
          Taxable: i.taxableAmount,
          GST: round2(i.cgstTotal + i.sgstTotal + i.igstTotal),
          GrandTotal: i.grandTotal,
          Paid: i.paidAmount,
        })),
        'fredna-sales-report',
        'SalesReport'
      )
    } else if (tab === 'purchase') {
      exportToExcel(
        purchaseRows.map((p) => ({
          BillNo: p.billNumber,
          Date: p.billDate,
          Supplier: supplierMap.get(p.supplierId)?.name,
          Taxable: p.taxableAmount,
          GST: round2(p.cgstTotal + p.sgstTotal + p.igstTotal),
          GrandTotal: p.grandTotal,
        })),
        'fredna-purchase-report',
        'PurchaseReport'
      )
    } else if (tab === 'stock') {
      exportToExcel(stockRows, 'fredna-stock-report', 'StockReport')
    } else if (tab === 'expiry') {
      exportToExcel(expiryRows, 'fredna-expiry-report', 'ExpiryReport')
    } else if (tab === 'outstanding') {
      exportToExcel(outstandingRows, 'fredna-customer-outstanding', 'Outstanding')
    } else if (tab === 'pl') {
      const pl = accounting.profitAndLoss
      exportToExcel(
        [
          { Particular: 'Sales Revenue', Amount: pl.salesRevenue },
          { Particular: 'Less: Sales Returns', Amount: -pl.salesReturns },
          { Particular: 'Net Sales', Amount: pl.netSales },
          { Particular: 'Less: COGS', Amount: -pl.cogs },
          { Particular: 'Gross Profit', Amount: pl.grossProfit },
          { Particular: 'Less: Operating Expenses', Amount: -pl.operatingExpenses },
          { Particular: 'Net Profit', Amount: pl.netProfit },
        ],
        'fredna-profit-and-loss',
        'ProfitAndLoss'
      )
    } else if (tab === 'tb') {
      exportToExcel(accounting.trialBalance, 'fredna-trial-balance', 'TrialBalance')
    } else {
      handleTallyExcelWorkbook()
      return
    }
    notify('Excel Exported', 'Report downloaded as .xlsx')
  }

  const handleTallyExcelWorkbook = () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        tallyVoucherRows.map((v) => ({
          Date: v.date,
          'Voucher No': v.vNo,
          'Voucher Type': v.vType,
          'Party / Ledger Name': v.ledger,
          'Debit (Dr)': v.debit,
          'Credit (Cr)': v.credit,
        }))
      ),
      'Tally Day Book'
    )
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        salesRows.map((i) => ({
          Date: i.invoiceDate,
          'Voucher No': i.invoiceNumber,
          Party: customerMap.get(i.customerId)?.name,
          GSTIN: customerMap.get(i.customerId)?.gstin,
          Taxable: i.taxableAmount,
          CGST: i.cgstTotal,
          SGST: i.sgstTotal,
          IGST: i.igstTotal,
          Total: i.grandTotal,
        }))
      ),
      'Sales Register'
    )
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(accounting.trialBalance),
      'Trial Balance'
    )
    XLSX.writeFile(wb, 'fredna-tally-style-export.xlsx')
    notify('Tally-Style Excel Downloaded', 'Exported multi-sheet workbook (Day Book, Sales Register & Trial Balance).')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Business & Accounting Reports"
        subtitle="Sales, Purchase, Stock, Expiry, Customer Outstanding, Profit & Loss, Trial Balance & Tally-Style Excel Export"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExportCurrentTab}>
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print Report
            </Button>
          </>
        }
      />

      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 text-xs no-print">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-slate-700">Date Range:</span>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-36" />
          <span className="text-slate-400">to</span>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-36" />
        </div>
        <span className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
          Demo figures reflect simulated transactions in local storage.
        </span>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="no-print">
          <TabsTrigger value="sales">Sales Report</TabsTrigger>
          <TabsTrigger value="purchase">Purchase Report</TabsTrigger>
          <TabsTrigger value="stock">Stock Report</TabsTrigger>
          <TabsTrigger value="expiry">Expiry Report</TabsTrigger>
          <TabsTrigger value="outstanding">Customer Outstanding</TabsTrigger>
          <TabsTrigger value="pl">Profit & Loss</TabsTrigger>
          <TabsTrigger value="tb">Trial Balance</TabsTrigger>
          <TabsTrigger value="tally">Tally-Style Excel Export</TabsTrigger>
        </TabsList>

        <TabsContent value="sales">
          <DataTable
            data={salesRows}
            keyExtractor={(i) => i.id}
            columns={[
              { key: 'inv', header: 'Invoice #', render: (i) => <span className="font-mono font-semibold">{i.invoiceNumber}</span> },
              { key: 'date', header: 'Date', sortValue: (i) => i.invoiceDate, render: (i) => formatDate(i.invoiceDate) },
              { key: 'cust', header: 'Customer', render: (i) => customerMap.get(i.customerId)?.name || '-' },
              { key: 'tax', header: 'Taxable', align: 'right', render: (i) => formatINR(i.taxableAmount) },
              { key: 'gst', header: 'GST', align: 'right', render: (i) => formatINR(i.cgstTotal + i.sgstTotal + i.igstTotal) },
              { key: 'tot', header: 'Grand Total', align: 'right', sortValue: (i) => i.grandTotal, render: (i) => <span className="font-semibold">{formatINR(i.grandTotal)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="purchase">
          <DataTable
            data={purchaseRows}
            keyExtractor={(p) => p.id}
            columns={[
              { key: 'bill', header: 'Bill #', render: (p) => <span className="font-mono font-semibold">{p.billNumber}</span> },
              { key: 'date', header: 'Date', sortValue: (p) => p.billDate, render: (p) => formatDate(p.billDate) },
              { key: 'sup', header: 'Supplier', render: (p) => supplierMap.get(p.supplierId)?.name || '-' },
              { key: 'tax', header: 'Taxable', align: 'right', render: (p) => formatINR(p.taxableAmount) },
              { key: 'gst', header: 'GST (ITC)', align: 'right', render: (p) => formatINR(p.cgstTotal + p.sgstTotal + p.igstTotal) },
              { key: 'tot', header: 'Total', align: 'right', render: (p) => <span className="font-semibold">{formatINR(p.grandTotal)}</span> },
            ]}
          />
        </TabsContent>

        <TabsContent value="stock">
          <DataTable
            data={stockRows}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono">{r.sku}</span> },
              { key: 'name', header: 'Product', sortValue: (r) => r.name, render: (r) => r.name },
              { key: 'cat', header: 'Category', render: (r) => r.category },
              { key: 'qty', header: 'Stock', align: 'right', sortValue: (r) => r.stock, render: (r) => r.stock },
              { key: 'val', header: 'Valuation', align: 'right', sortValue: (r) => r.value, render: (r) => <span className="font-semibold">{formatINR(r.value)}</span> },
              { key: 'st', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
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
              { key: 'e', header: 'Expiry Date', sortValue: (r) => r.expiryDate, render: (r) => formatDate(r.expiryDate) },
              { key: 'q', header: 'Available Qty', align: 'right', render: (r) => r.qtyAvailable },
              { key: 'st', header: 'Expiry Status', render: (r) => <StatusBadge status={r.expStatus} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="outstanding">
          <DataTable
            data={outstandingRows}
            keyExtractor={(r) => r.id}
            columns={[
              { key: 'c', header: 'Customer', render: (r) => <span className="font-medium">{r.customerName}</span> },
              { key: 'i', header: 'Invoice #', render: (r) => <span className="font-mono">{r.invoiceNumber}</span> },
              { key: 'd', header: 'Date', render: (r) => formatDate(r.date) },
              { key: 'tot', header: 'Billed', align: 'right', render: (r) => formatINR(r.grandTotal) },
              { key: 'paid', header: 'Paid', align: 'right', render: (r) => formatINR(r.paidAmount) },
              { key: 'out', header: 'Outstanding', align: 'right', sortValue: (r) => r.outstanding, render: (r) => <span className="font-bold text-red-600">{formatINR(r.outstanding)}</span> },
              { key: 'age', header: 'Ageing', render: (r) => r.bucket },
            ]}
          />
        </TabsContent>

        <TabsContent value="pl">
          <Card className="print-container">
            <CardHeader className="border-b bg-slate-50/70">
              <CardTitle>Statement of Profit & Loss ({fromDate} to {toDate})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <tbody className="divide-y">
                  <tr><td className="p-3">Gross Sales Revenue (Excl. GST)</td><td className="p-3 text-right tabular-nums">{formatINR(accounting.profitAndLoss.salesRevenue)}</td></tr>
                  <tr><td className="p-3 text-red-600">Less: Sales Returns</td><td className="p-3 text-right tabular-nums text-red-600">- {formatINR(accounting.profitAndLoss.salesReturns)}</td></tr>
                  <tr className="bg-slate-50 font-semibold"><td className="p-3">Net Sales</td><td className="p-3 text-right tabular-nums">{formatINR(accounting.profitAndLoss.netSales)}</td></tr>
                  <tr><td className="p-3">Less: Cost of Goods Sold (COGS)</td><td className="p-3 text-right tabular-nums">- {formatINR(accounting.profitAndLoss.cogs)}</td></tr>
                  <tr className="bg-blue-50/50 font-bold text-navy-900"><td className="p-3">Gross Profit ({accounting.profitAndLoss.grossMarginPct}%)</td><td className="p-3 text-right tabular-nums">{formatINR(accounting.profitAndLoss.grossProfit)}</td></tr>
                  <tr><td className="p-3">Less: Operating Expenses</td><td className="p-3 text-right tabular-nums">- {formatINR(accounting.profitAndLoss.operatingExpenses)}</td></tr>
                  <tr className="border-t-2 border-navy-900 bg-emerald-50 font-bold text-emerald-900 text-base">
                    <td className="p-3.5">Net Profit ({accounting.profitAndLoss.netMarginPct}%)</td>
                    <td className="p-3.5 text-right tabular-nums">{formatINR(accounting.profitAndLoss.netProfit)}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tb">
          <Card className="print-container">
            <CardHeader className="border-b bg-slate-50/70">
              <CardTitle>Trial Balance ({fromDate} to {toDate})</CardTitle>
              <CardDescription>Double-entry balanced across Opening, Period & Closing Dr/Cr</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-navy-900 text-white">
                    <th className="p-2.5 text-left">Ledger Account</th>
                    <th className="p-2.5 text-right">Opening Dr</th>
                    <th className="p-2.5 text-right">Opening Cr</th>
                    <th className="p-2.5 text-right">Period Dr</th>
                    <th className="p-2.5 text-right">Period Cr</th>
                    <th className="p-2.5 text-right">Closing Dr</th>
                    <th className="p-2.5 text-right">Closing Cr</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {accounting.trialBalance.map((r) => (
                    <tr key={r.ledger}>
                      <td className="p-2.5 font-medium">{r.ledger}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.openingDr ? formatINR(r.openingDr) : '-'}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.openingCr ? formatINR(r.openingCr) : '-'}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.periodDr ? formatINR(r.periodDr) : '-'}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.periodCr ? formatINR(r.periodCr) : '-'}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums">{r.closingDr ? formatINR(r.closingDr) : '-'}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums">{r.closingCr ? formatINR(r.closingCr) : '-'}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-navy-900 bg-slate-100 font-bold text-navy-900">
                    <td className="p-2.5">Grand Total</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(tbTotals.openDr)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(tbTotals.openCr)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(tbTotals.perDr)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(tbTotals.perCr)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(tbTotals.closeDr)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(tbTotals.closeCr)}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tally" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Tally-Style Multi-Sheet Excel Export</CardTitle>
                <CardDescription>
                  Exports Tally Day Book, GST Sales Register & Trial Balance in a single `.xlsx` workbook ready for Tally import or CA review.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/tally-report">
                  <Button variant="outline" size="sm">
                    <FileCode2 className="h-4 w-4" /> Open Direct Tally XML Page
                  </Button>
                </Link>
                <Button variant="accent" size="sm" onClick={handleTallyExcelWorkbook}>
                  <FileSpreadsheet className="h-4 w-4" /> Download Tally Excel (.xlsx)
                </Button>
              </div>
            </CardHeader>
          </Card>

          <DataTable
            data={tallyVoucherRows}
            keyExtractor={(v) => v.id}
            columns={[
              { key: 'd', header: 'Date', sortValue: (v) => v.date, render: (v) => formatDate(v.date) },
              { key: 'vno', header: 'Voucher #', render: (v) => <span className="font-mono font-semibold">{v.vNo}</span> },
              { key: 'vt', header: 'Voucher Type', render: (v) => v.vType },
              { key: 'l', header: 'Party / Ledger', render: (v) => v.ledger },
              { key: 'dr', header: 'Debit (Dr)', align: 'right', render: (v) => (v.debit ? formatINR(v.debit) : '-') },
              { key: 'cr', header: 'Credit (Cr)', align: 'right', render: (v) => (v.credit ? formatINR(v.credit) : '-') },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
