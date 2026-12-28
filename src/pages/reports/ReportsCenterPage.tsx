import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getCustomerOutstanding, getInvoiceStatusComputed, getSupplierOutstanding, round2 } from '@/lib/erp-engine'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { exportToCSV, exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { BrandLogo } from '@/components/shared/BrandLogo'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'

type ReportKind =
  | 'orders'
  | 'invoices'
  | 'purchases'
  | 'creditNotes'
  | 'debitNotes'
  | 'customers'
  | 'vendors'
  | 'products'
  | 'stockMovement'
  | 'inventory'
  | 'salesSummary'

const REPORT_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: 'orders', label: 'Order Report' },
  { id: 'invoices', label: 'Invoice Report' },
  { id: 'purchases', label: 'Purchase Report' },
  { id: 'creditNotes', label: 'Credit Note Report' },
  { id: 'debitNotes', label: 'Debit Note Report' },
  { id: 'customers', label: 'Customer Report' },
  { id: 'vendors', label: 'Vendor Report' },
  { id: 'products', label: 'Product Report' },
  { id: 'stockMovement', label: 'Stock Movement Report' },
  { id: 'inventory', label: 'Inventory Report' },
  { id: 'salesSummary', label: 'Sales Summary' },
]

export function ReportsCenterPage() {
  const { state, can, recordDownload, notify } = useERP()

  const [report, setReport] = useState<ReportKind>('orders')
  const [fromDate, setFromDate] = useState(state.companySettings.financialYearStart || '2026-04-01')
  const [toDate, setToDate] = useState(state.companySettings.financialYearEnd || '2027-03-31')
  const [customerFilter, setCustomerFilter] = useState('ALL')
  const [vendorFilter, setVendorFilter] = useState('ALL')
  const [productFilter, setProductFilter] = useState('ALL')
  const [groupFilter, setGroupFilter] = useState('ALL')
  const [subgroupFilter, setSubgroupFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const vendorMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])
  const productMap = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products])

  const inRange = (d: string) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate)

  const matchProductFilters = (prodId: string) => {
    const p = productMap.get(prodId)
    if (!p) return false
    if (productFilter !== 'ALL' && p.id !== productFilter) return false
    if (groupFilter !== 'ALL' && p.productGroupId !== groupFilter) return false
    if (subgroupFilter !== 'ALL' && p.productSubgroupId !== subgroupFilter) return false
    return true
  }

  const orderRows = useMemo(
    () =>
      state.salesOrders
        .filter((o) => {
          if (!inRange(o.orderDate)) return false
          if (customerFilter !== 'ALL' && o.customerId !== customerFilter) return false
          if (statusFilter !== 'ALL' && o.status !== statusFilter) return false
          if (productFilter !== 'ALL' || groupFilter !== 'ALL' || subgroupFilter !== 'ALL') {
            if (!o.items.some((it) => matchProductFilters(it.productId))) return false
          }
          return true
        })
        .map((o) => ({
          id: o.id,
          'Order #': o.orderNumber,
          Date: o.orderDate,
          Customer: customerMap.get(o.customerId)?.name || '-',
          Items: o.items.length,
          Taxable: o.taxableAmount,
          GST: round2(o.cgstTotal + o.sgstTotal + o.igstTotal),
          Total: o.grandTotal,
          Status: o.status,
          'Invoice #': o.invoiceNumber || '-',
        })),
    [state.salesOrders, fromDate, toDate, customerFilter, statusFilter, productFilter, groupFilter, subgroupFilter, customerMap]
  )

  const invoiceRows = useMemo(
    () =>
      state.salesInvoices
        .filter((i) => {
          if (!inRange(i.invoiceDate)) return false
          if (customerFilter !== 'ALL' && i.customerId !== customerFilter) return false
          const st = getInvoiceStatusComputed(i)
          if (statusFilter !== 'ALL' && st !== statusFilter) return false
          if (productFilter !== 'ALL' || groupFilter !== 'ALL' || subgroupFilter !== 'ALL') {
            if (i.items.length === 0 || !i.items.some((it) => matchProductFilters(it.productId))) return false
          }
          return true
        })
        .map((i) => ({
          id: i.id,
          'Invoice #': i.invoiceNumber,
          Date: i.invoiceDate,
          Customer: customerMap.get(i.customerId)?.name || '-',
          Source: i.sourceNumber || i.orderReference || 'Direct',
          Taxable: i.taxableAmount,
          GST: round2(i.cgstTotal + i.sgstTotal + i.igstTotal),
          Total: i.grandTotal,
          Paid: i.paidAmount,
          Status: getInvoiceStatusComputed(i),
        })),
    [state.salesInvoices, fromDate, toDate, customerFilter, statusFilter, productFilter, groupFilter, subgroupFilter, customerMap]
  )

  const purchaseRows = useMemo(
    () =>
      state.purchaseInvoices
        .filter((p) => {
          if (!inRange(p.billDate)) return false
          if (vendorFilter !== 'ALL' && p.supplierId !== vendorFilter) return false
          if (statusFilter !== 'ALL' && p.status !== statusFilter) return false
          if (productFilter !== 'ALL' || groupFilter !== 'ALL' || subgroupFilter !== 'ALL') {
            if (!p.items.some((it) => matchProductFilters(it.productId))) return false
          }
          return true
        })
        .map((p) => ({
          id: p.id,
          'Purchase #': p.billNumber,
          Date: p.billDate,
          Vendor: vendorMap.get(p.supplierId)?.name || '-',
          'Vendor Inv #': p.supplierInvoiceNumber,
          Taxable: p.taxableAmount,
          GST: round2(p.cgstTotal + p.sgstTotal + p.igstTotal),
          Total: p.grandTotal,
          Status: p.status,
        })),
    [state.purchaseInvoices, fromDate, toDate, vendorFilter, statusFilter, productFilter, groupFilter, subgroupFilter, vendorMap]
  )

  const creditNoteRows = useMemo(
    () =>
      state.creditNotes
        .filter((c) => {
          if (!inRange(c.date)) return false
          if (customerFilter !== 'ALL' && c.customerId !== customerFilter) return false
          if (statusFilter !== 'ALL' && c.status !== statusFilter && c.noteKind !== statusFilter) return false
          return true
        })
        .map((c) => ({
          id: c.id,
          'Credit Note #': c.creditNoteNumber,
          Date: c.date,
          Customer: customerMap.get(c.customerId)?.name || '-',
          Type: c.noteKind,
          'Stock Impact': c.affectsInventory ? 'Increases Stock' : 'Financial Only',
          Reason: c.reason,
          Total: c.totalAmount,
          Status: c.status,
        })),
    [state.creditNotes, fromDate, toDate, customerFilter, statusFilter, customerMap]
  )

  const debitNoteRows = useMemo(
    () =>
      state.debitNotes
        .filter((d) => {
          if (!inRange(d.date)) return false
          if (vendorFilter !== 'ALL' && d.vendorId !== vendorFilter) return false
          if (statusFilter !== 'ALL' && d.status !== statusFilter && d.noteKind !== statusFilter) return false
          return true
        })
        .map((d) => ({
          id: d.id,
          'Debit Note #': d.debitNoteNumber,
          Date: d.date,
          Vendor: vendorMap.get(d.vendorId)?.name || '-',
          Type: d.noteKind,
          'Stock Impact': d.affectsInventory ? 'Reduces Stock' : 'Financial Only',
          Reason: d.reason,
          Total: d.totalAmount,
          Status: d.status,
        })),
    [state.debitNotes, fromDate, toDate, vendorFilter, statusFilter, vendorMap]
  )

  const customerRows = useMemo(
    () =>
      state.customers
        .filter((c) => {
          if (customerFilter !== 'ALL' && c.id !== customerFilter) return false
          if (statusFilter !== 'ALL' && c.status !== statusFilter) return false
          return true
        })
        .map((c) => {
          const stats = getCustomerOutstanding(c, state.salesInvoices, state.creditNotes, state.receipts)
          return {
            id: c.id,
            Code: c.code,
            Customer: c.name,
            Type: c.type,
            GSTIN: c.gstin || 'Unregistered',
            City: c.city,
            'Total Sales': stats.invoicedTotal,
            'Total Paid': stats.paidTotal,
            Outstanding: stats.outstanding,
            Status: c.status,
          }
        }),
    [state.customers, state.salesInvoices, state.creditNotes, state.receipts, customerFilter, statusFilter]
  )

  const vendorRows = useMemo(
    () =>
      state.suppliers
        .filter((s) => {
          if (vendorFilter !== 'ALL' && s.id !== vendorFilter) return false
          if (statusFilter !== 'ALL' && s.status !== statusFilter) return false
          return true
        })
        .map((s) => ({
          id: s.id,
          Code: s.code,
          Vendor: s.name,
          GSTIN: s.gstin,
          City: s.city,
          'Payment Terms': s.paymentTerms,
          Payable: getSupplierOutstanding(s, state.purchaseInvoices, state.supplierPayments),
          Status: s.status,
        })),
    [state.suppliers, state.purchaseInvoices, state.supplierPayments, vendorFilter, statusFilter]
  )

  const productRows = useMemo(
    () =>
      state.products
        .filter((p) => matchProductFilters(p.id) && (statusFilter === 'ALL' || p.status === statusFilter))
        .map((p) => ({
          id: p.id,
          SKU: p.sku,
          Product: p.name,
          Group: p.category,
          Subgroup: p.productSubgroup || '-',
          UOM: p.uom,
          'Purchase Price': p.purchasePrice,
          'Selling Price': p.sellingPrice,
          Stock: p.currentStock,
        })),
    [state.products, productFilter, groupFilter, subgroupFilter, statusFilter]
  )

  const stockMovementRows = useMemo(
    () =>
      state.stockLedger
        .filter((e) => inRange(e.date) && matchProductFilters(e.productId))
        .map((e) => {
          const p = productMap.get(e.productId)
          return {
            id: e.id,
            Date: e.date,
            SKU: p?.sku || '-',
            Product: p?.name || e.productId,
            Type: e.type,
            'Ref Doc #': e.referenceNumber,
            'Stock In': e.qtyIn,
            'Stock Out': e.qtyOut,
            'Previous Stock': e.previousStock,
            'Updated Stock': e.updatedStock,
          }
        }),
    [state.stockLedger, fromDate, toDate, productFilter, groupFilter, subgroupFilter, productMap]
  )

  const inventoryRows = useMemo(
    () =>
      state.products
        .filter((p) => matchProductFilters(p.id))
        .map((p) => ({
          id: p.id,
          SKU: p.sku,
          Product: p.name,
          Group: p.category,
          Subgroup: p.productSubgroup || '-',
          'Available Stock': p.currentStock,
          'Min Stock': p.minStockLevel,
          'Cost Rate': p.purchasePrice,
          'Inventory Value': round2(p.currentStock * p.purchasePrice),
          Status: p.currentStock <= p.minStockLevel ? 'Low Stock' : 'Optimal',
        })),
    [state.products, productFilter, groupFilter, subgroupFilter]
  )

  const salesSummaryRows = useMemo(() => {
    const map = new Map<string, { customer: string; invoices: number; taxable: number; gst: number; total: number; paid: number }>()
    state.salesInvoices
      .filter((i) => i.status !== 'Cancelled' && inRange(i.invoiceDate) && (customerFilter === 'ALL' || i.customerId === customerFilter))
      .forEach((i) => {
        const cname = customerMap.get(i.customerId)?.name || i.customerId
        const prev = map.get(i.customerId) || { customer: cname, invoices: 0, taxable: 0, gst: 0, total: 0, paid: 0 }
        prev.invoices += 1
        prev.taxable = round2(prev.taxable + i.taxableAmount)
        prev.gst = round2(prev.gst + i.cgstTotal + i.sgstTotal + i.igstTotal)
        prev.total = round2(prev.total + i.grandTotal)
        prev.paid = round2(prev.paid + i.paidAmount)
        map.set(i.customerId, prev)
      })
    return Array.from(map.entries()).map(([id, v]) => ({
      id,
      Customer: v.customer,
      Invoices: v.invoices,
      Taxable: v.taxable,
      GST: v.gst,
      'Total Sales': v.total,
      Collected: v.paid,
      Pending: round2(v.total - v.paid),
    }))
  }, [state.salesInvoices, fromDate, toDate, customerFilter, customerMap])

  const activeRows = useMemo(() => {
    switch (report) {
      case 'orders': return orderRows
      case 'invoices': return invoiceRows
      case 'purchases': return purchaseRows
      case 'creditNotes': return creditNoteRows
      case 'debitNotes': return debitNoteRows
      case 'customers': return customerRows
      case 'vendors': return vendorRows
      case 'products': return productRows
      case 'stockMovement': return stockMovementRows
      case 'inventory': return inventoryRows
      case 'salesSummary': return salesSummaryRows
    }
  }, [
    report,
    orderRows,
    invoiceRows,
    purchaseRows,
    creditNoteRows,
    debitNoteRows,
    customerRows,
    vendorRows,
    productRows,
    stockMovementRows,
    inventoryRows,
    salesSummaryRows,
  ])

  const dynamicColumns = useMemo<ColumnDef<Record<string, unknown>>[]>(() => {
    const sample = activeRows[0]
    if (!sample) return []
    const moneyCols = new Set([
      'Taxable', 'GST', 'Total', 'Paid', 'Total Sales', 'Total Paid', 'Outstanding',
      'Payable', 'Purchase Price', 'Selling Price', 'Cost Rate', 'Inventory Value', 'Collected', 'Pending',
    ])
    const numCols = new Set(['Items', 'Stock', 'Stock In', 'Stock Out', 'Previous Stock', 'Updated Stock', 'Available Stock', 'Min Stock', 'Invoices'])
    return Object.keys(sample)
      .filter((k) => k !== 'id')
      .map((key) => ({
        key,
        header: key,
        align: moneyCols.has(key) || numCols.has(key) ? ('right' as const) : ('left' as const),
        sortValue: (row) => {
          const val = row[key]
          return typeof val === 'number' ? val : String(val ?? '')
        },
        render: (row) => {
          const val = row[key]
          if (key === 'Date' && typeof val === 'string') return formatDate(val)
          if (moneyCols.has(key) && typeof val === 'number') return formatINR(val)
          return String(val ?? '-')
        },
      }))
  }, [activeRows])

  const handleExport = (format: 'xlsx' | 'csv') => {
    if (activeRows.length === 0) {
      notify('No Filtered Records', 'Adjust filters to export data.', 'warning')
      return
    }
    const cleanRows = activeRows.map(({ id: _id, ...rest }) => rest)
    const label = REPORT_TABS.find((t) => t.id === report)?.label.toLowerCase().replace(/\s+/g, '-') || report
    const fname = `fds-${label}-${toISODate()}`
    if (format === 'xlsx') {
      exportToExcel(cleanRows, fname, 'Report')
      recordDownload({
        fileName: `${fname}.xlsx`,
        fileType: 'Report',
        module: 'Reports',
        recordCount: cleanRows.length,
        downloadKind: 'excel-json',
        payload: JSON.stringify(cleanRows),
      })
    } else {
      const csv = exportToCSV(cleanRows, fname)
      recordDownload({
        fileName: `${fname}.csv`,
        fileType: 'CSV Export',
        module: 'Reports',
        recordCount: cleanRows.length,
        downloadKind: 'text',
        payload: csv,
      })
    }
    notify('Report Exported', `Downloaded ${cleanRows.length} filtered records as .${format}.`)
  }

  return (
    <div className="space-y-4">
      {/* Print-Only Official FDS Report Header */}
      <div className="hidden print-only border-b-2 border-brand-blue pb-3 mb-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div className="border-l border-brand-border pl-3">
              <div className="text-sm font-bold text-brand-blue">{state.companySettings.companyName}</div>
              <div className="text-[11px] text-brand-text-secondary">
                {REPORT_TABS.find((t) => t.id === report)?.label} • {formatDate(fromDate)} to {formatDate(toDate)}
              </div>
            </div>
          </div>
          <div className="text-right text-[10px] text-brand-text-secondary">
            <div>GSTIN: {state.companySettings.gstin}</div>
            <div>Printed: {formatDate(toISODate())}</div>
          </div>
        </div>
      </div>

      <PageHeader
        title="Business Reports Center"
        subtitle="Filter and export Orders, Invoices, Purchases, Credit/Debit Notes, Masters, Inventory, Stock Movement & Sales Summary"
        actions={
          can('reports', 'export') ? (
            <>
              <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                <Download className="h-3.5 w-3.5" /> Export Filtered CSV
              </Button>
              <Button variant="accent" size="sm" onClick={() => handleExport('xlsx')}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Filtered Excel
              </Button>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </>
          ) : null
        }
      />

      {/* Report Selector Pills */}
      <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-white p-2 no-print">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReport(t.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              report === t.id
                ? 'bg-navy-900 text-white shadow-sm'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Comprehensive Filter Bar */}
      <Card className="no-print">
        <CardContent className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="text-[11px] font-medium text-slate-500">From Date</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">To Date</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Customer</label>
            <Select value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} className="h-8">
              <option value="ALL">All Customers</option>
              {state.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Vendor</label>
            <Select value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} className="h-8">
              <option value="ALL">All Vendors</option>
              {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Product</label>
            <Select value={productFilter} onChange={(e) => setProductFilter(e.target.value)} className="h-8">
              <option value="ALL">All Products</option>
              {state.products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Product Group</label>
            <Select
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value)
                setSubgroupFilter('ALL')
              }}
              className="h-8"
            >
              <option value="ALL">All Groups</option>
              {state.productGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Product Subgroup</label>
            <Select value={subgroupFilter} onChange={(e) => setSubgroupFilter(e.target.value)} className="h-8">
              <option value="ALL">All Subgroups</option>
              {state.productSubgroups
                .filter((s) => groupFilter === 'ALL' || s.productGroupId === groupFilter)
                .map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-500">Status</label>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8">
              <option value="ALL">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Approved">Approved</option>
              <option value="Invoiced">Invoiced</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Overdue">Overdue</option>
              <option value="Adjusted">Adjusted</option>
              <option value="Active">Active</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      <DataTable
        data={activeRows as Array<Record<string, unknown> & { id: string }>}
        columns={dynamicColumns}
        keyExtractor={(r) => String(r.id)}
        pageSize={15}
      />
    </div>
  )
}
