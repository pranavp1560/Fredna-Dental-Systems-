import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Lock,
  Plus,
  Upload,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { SalesOrder, SalesOrderStatus } from '@/types/erp'
import { BulkStatusBar, type BulkStatusOption } from '@/components/shared/BulkStatusBar'
import { OperationsFilterBar, type DatePresetKey } from '@/components/shared/OperationsFilterBar'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'

export function OrdersPage() {
  const {
    state,
    can,
    approveSalesOrder,
    convertOrderToInvoice,
    bulkUpdateOrderStatus,
    recordDownload,
    notify,
  } = useERP()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [tab, setTab] = useState<'ALL' | 'Draft' | 'Approved' | 'Invoiced' | 'Cancelled'>('ALL')
  const [search, setSearch] = useState('')
  const [customerFilter, setCustomerFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [viewingOrder, setViewingOrder] = useState<SalesOrder | null>(null)

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  useEffect(() => {
    const orderParam = searchParams.get('order')
    if (orderParam) {
      const found = state.salesOrders.find((o) => o.id === orderParam || o.orderNumber === orderParam)
      if (found) setViewingOrder(found)
    }
    if (searchParams.get('new') === '1') {
      setSearchParams({}, { replace: true })
      navigate('/orders/new')
    }
  }, [searchParams, state.salesOrders, navigate, setSearchParams])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.salesOrders.filter((o) => {
      if (tab !== 'ALL' && o.status !== tab) return false
      if (customerFilter !== 'ALL' && o.customerId !== customerFilter) return false
      if (fromDate && o.orderDate < fromDate) return false
      if (toDate && o.orderDate > toDate) return false
      if (!q) return true
      const cname = customerMap.get(o.customerId)?.name.toLowerCase() || ''
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        cname.includes(q) ||
        (o.invoiceNumber?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [state.salesOrders, tab, customerFilter, fromDate, toDate, search, customerMap])

  const counts = useMemo(
    () => ({
      all: state.salesOrders.length,
      draft: state.salesOrders.filter((o) => o.status === 'Draft').length,
      approved: state.salesOrders.filter((o) => o.status === 'Approved').length,
      invoiced: state.salesOrders.filter((o) => o.status === 'Invoiced').length,
      cancelled: state.salesOrders.filter((o) => o.status === 'Cancelled').length,
    }),
    [state.salesOrders]
  )

  const handleExportSelected = () => {
    const list = selectedKeys.size > 0 ? filtered.filter((o) => selectedKeys.has(o.id)) : filtered
    if (list.length === 0) {
      notify('No Orders', 'Select or filter at least one order to export.', 'warning')
      return
    }
    const rows = list.map((o) => ({
      'Order Number': o.orderNumber,
      'Order Date': o.orderDate,
      'Customer Code': customerMap.get(o.customerId)?.code || '',
      Customer: customerMap.get(o.customerId)?.name || '',
      Salesperson: o.salesperson,
      Items: o.items.length,
      Taxable: o.taxableAmount,
      GST: o.cgstTotal + o.sgstTotal + o.igstTotal,
      'Grand Total': o.grandTotal,
      Status: o.status,
      'Linked Invoice': o.invoiceNumber || '-',
    }))
    const fname = `fds-orders-${toISODate()}`
    exportToExcel(rows, fname, 'Orders')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Orders',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'Orders' }),
    })
    notify('Orders Exported', `${rows.length} order records downloaded & logged in Downloads.`)
  }

  const columns: ColumnDef<SalesOrder>[] = [
    {
      key: 'num',
      header: 'Order #',
      sortValue: (o) => o.orderNumber,
      render: (o) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-semibold text-navy-900">{o.orderNumber}</span>
          {o.status === 'Invoiced' && (
            <span title="Invoiced Order">
              <Lock className="h-3 w-3 text-slate-400" />
            </span>
          )}
        </div>
      ),
    },
    { key: 'date', header: 'Order Date', sortValue: (o) => o.orderDate, render: (o) => formatDate(o.orderDate) },
    {
      key: 'cust',
      header: 'Customer',
      sortValue: (o) => customerMap.get(o.customerId)?.name || '',
      render: (o) => (
        <div>
          <div className="font-medium text-slate-900">{customerMap.get(o.customerId)?.name || '-'}</div>
          <div className="text-[11px] text-slate-500">{o.salesperson}</div>
        </div>
      ),
    },
    { key: 'items', header: 'Items', align: 'center', render: (o) => <Badge variant="slate">{o.items.length} SKUs</Badge> },
    { key: 'tot', header: 'Grand Total', align: 'right', sortValue: (o) => o.grandTotal, render: (o) => <span className="font-semibold">{formatINR(o.grandTotal)}</span> },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    {
      key: 'inv',
      header: 'Invoice Link',
      render: (o) =>
        o.invoiceNumber ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/invoices?view=${o.invoiceId}`)
            }}
            className="font-mono text-xs font-semibold text-blue-600 hover:underline"
          >
            {o.invoiceNumber}
          </button>
        ) : (
          <span className="text-slate-400">-</span>
        ),
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (o) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {(o.status !== 'Invoiced' ? can('orders', 'edit') : can('orders', 'special')) && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/orders/${o.id}/edit`)}>
              <Edit3 className="h-3.5 w-3.5" /> {o.status === 'Invoiced' ? 'Adjust' : 'Edit'}
            </Button>
          )}
          {o.status === 'Draft' && can('orders', 'approve') && (
            <Button size="sm" variant="success" onClick={() => approveSalesOrder(o.id)}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
            </Button>
          )}
          {o.status === 'Approved' && can('orders', 'generateInvoice') && (
            <Button
              size="sm"
              variant="accent"
              onClick={() => {
                const inv = convertOrderToInvoice(o.id)
                if (inv) navigate(`/invoices?view=${inv.id}`)
              }}
            >
              <FileText className="h-3.5 w-3.5" /> Generate Invoice
            </Button>
          )}
        </div>
      ),
    },
  ]

  const liveViewing = viewingOrder
    ? state.salesOrders.find((o) => o.id === viewingOrder.id) || viewingOrder
    : null

  const bulkOrderStatusOptions = useMemo<BulkStatusOption[]>(() => {
    const opts: BulkStatusOption[] = []
    if (can('orders', 'approve')) opts.push({ value: 'Approved', label: 'Approved' })
    if (can('orders', 'generateInvoice')) opts.push({ value: 'Invoiced', label: 'Invoiced' })
    if (can('orders', 'delete') || can('orders', 'special') || can('orders', 'edit')) {
      opts.push({ value: 'Cancelled', label: 'Cancelled' })
    }
    return opts
  }, [can])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders (Draft → Approved → Invoiced)"
        subtitle="Three-stage order workflow with role-based approvals, invoiced-order audit protection, and 3-step Excel import"
        actions={
          <>
            {can('orders', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/orders/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('orders', 'export') && (
              <Button variant="outline" size="sm" onClick={handleExportSelected}>
                <Download className="h-3.5 w-3.5" /> Export {selectedKeys.size > 0 ? `(${selectedKeys.size})` : 'Excel'}
              </Button>
            )}
            {can('orders', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/orders/new')}>
                <Plus className="h-3.5 w-3.5" /> Add New Order
              </Button>
            )}
          </>
        }
      />

      <OperationsFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search order #, invoice # or customer..."
        groups={[
          {
            label: 'Status',
            value: tab,
            onChange: (v) => setTab(v as typeof tab),
            options: [
              { value: 'Draft', label: 'Draft', count: counts.draft },
              { value: 'Approved', label: 'Approved', count: counts.approved },
              { value: 'Invoiced', label: 'Invoiced', count: counts.invoiced },
              { value: 'Cancelled', label: 'Cancelled', count: counts.cancelled },
            ],
          },
        ]}
        dateFilter={{
          preset: datePreset,
          fromDate,
          toDate,
          onPresetChange: (preset, range) => {
            setDatePreset(preset)
            setFromDate(range.from)
            setToDate(range.to)
          },
          onFromDateChange: (val) => {
            setDatePreset('')
            setFromDate(val)
          },
          onToDateChange: (val) => {
            setDatePreset('')
            setToDate(val)
          },
        }}
        advancedActiveCount={customerFilter !== 'ALL' ? 1 : 0}
        advancedFilters={
          <div className="sm:col-span-6">
            <label className="mb-1 block text-[11px] font-medium text-brand-text-secondary">
              Customer
            </label>
            <Select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="h-8 bg-white text-xs"
            >
              <option value="ALL">All Customers</option>
              {state.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        }
        hasActiveFilters={
          Boolean(search) ||
          tab !== 'ALL' ||
          customerFilter !== 'ALL' ||
          Boolean(fromDate) ||
          Boolean(toDate)
        }
        onResetAll={() => {
          setSearch('')
          setTab('ALL')
          setCustomerFilter('ALL')
          setDatePreset('')
          setFromDate('')
          setToDate('')
        }}
      />

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(o) => o.id}
        pageSize={50}
        itemLabel="order(s)"
        selectable
        selectedKeys={selectedKeys}
        onSelectionChange={setSelectedKeys}
        bulkBar={
          <BulkStatusBar
            selectedCount={selectedKeys.size}
            totalCount={filtered.length}
            itemLabel="order(s)"
            statusOptions={bulkOrderStatusOptions}
            onApplyStatus={(status) => {
              bulkUpdateOrderStatus(Array.from(selectedKeys), status as SalesOrderStatus)
              setSelectedKeys(new Set())
            }}
            onSelectAllFiltered={() => setSelectedKeys(new Set(filtered.map((o) => o.id)))}
            onClearSelection={() => setSelectedKeys(new Set())}
          />
        }
        onRowClick={(o) => setViewingOrder(o)}
      />

      {/* Order Details Modal */}
      <Dialog open={Boolean(liveViewing)} onOpenChange={(o) => !o && setViewingOrder(null)}>
        <DialogContent className="max-w-3xl">
          {liveViewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>Order Details — {liveViewing.orderNumber}</span>
                  <StatusBadge status={liveViewing.status} />
                </DialogTitle>
                <DialogDescription>
                  {customerMap.get(liveViewing.customerId)?.name} • Date: {formatDate(liveViewing.orderDate)}
                  {liveViewing.approvedBy ? ` • Approved by ${liveViewing.approvedBy}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                <div className="max-h-[42vh] overflow-y-auto rounded border">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 border-b bg-slate-50">
                      <tr>
                        <th className="w-8 p-2 text-center">#</th>
                        <th className="p-2 text-left">Product</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Rate</th>
                        <th className="p-2 text-right">GST</th>
                        <th className="p-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {liveViewing.items.map((it, idx) => (
                        <tr key={it.id}>
                          <td className="p-2 text-center text-slate-500">{idx + 1}</td>
                          <td className="p-2">
                            <div className="font-medium text-slate-900">{it.productName}</div>
                            <div className="text-[10px] text-slate-500">{it.sku}</div>
                          </td>
                          <td className="p-2 text-right">{it.qty} {it.uom}</td>
                          <td className="p-2 text-right">{formatINR(it.rate)}</td>
                          <td className="p-2 text-right">{formatINR(it.cgstAmount + it.sgstAmount + it.igstAmount)}</td>
                          <td className="p-2 text-right font-semibold">{formatINR(it.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {liveViewing.lastEditedBy && (
                  <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                    Last adjusted by <strong>{liveViewing.lastEditedBy}</strong> at {liveViewing.lastEditedAt}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-3">
                  <div>
                    <Badge variant="slate" className="mr-2">{liveViewing.items.length} Items</Badge>
                    Grand Total: <strong className="text-base text-navy-900">{formatINR(liveViewing.grandTotal)}</strong>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {liveViewing.status === 'Draft' && can('orders', 'approve') && (
                      <Button size="sm" variant="success" onClick={() => approveSalesOrder(liveViewing.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve Order
                      </Button>
                    )}
                    {liveViewing.status === 'Approved' && can('orders', 'generateInvoice') && (
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() => {
                          const inv = convertOrderToInvoice(liveViewing.id)
                          setViewingOrder(null)
                          if (inv) navigate(`/invoices?view=${inv.id}`)
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" /> Generate Invoice
                      </Button>
                    )}
                    {liveViewing.invoiceId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setViewingOrder(null)
                          navigate(`/invoices?view=${liveViewing.invoiceId}`)
                        }}
                      >
                        View Invoice ({liveViewing.invoiceNumber})
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
