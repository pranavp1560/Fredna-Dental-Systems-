import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileDown, Layers, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getInvoiceOutstanding, getInvoiceStatusComputed } from '@/lib/erp-engine'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { downloadBulkInvoicesPDF, downloadInvoicePDF, exportToExcel } from '@/lib/export-utils'
import type { InvoicePaymentStatus, SalesInvoice } from '@/types/erp'
import { BulkStatusBar, type BulkStatusOption } from '@/components/shared/BulkStatusBar'
import { OperationsFilterBar, type DatePresetKey } from '@/components/shared/OperationsFilterBar'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { InvoicePrintView } from '@/components/sales/InvoicePrintView'

export function InvoicesPage() {
  const { state, can, bulkUpdateInvoiceStatus, setBulkProgress, recordDownload, notify } = useERP()
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [sourceFilter, setSourceFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())

  const [viewingInvoice, setViewingInvoice] = useState<SalesInvoice | null>(null)
  const [bulkPrintInvoices, setBulkPrintInvoices] = useState<SalesInvoice[]>([])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const regularInvoices = useMemo(
    () =>
      state.salesInvoices.filter(
        (inv) => inv.sourceType !== 'Surgical Guide' && !(inv.orderReference || '').startsWith('SG-')
      ),
    [state.salesInvoices]
  )

  useEffect(() => {
    const viewId = searchParams.get('view')
    if (viewId) {
      const found = regularInvoices.find((i) => i.id === viewId || i.invoiceNumber === viewId)
      if (found) setViewingInvoice(found)
    }
  }, [searchParams, regularInvoices])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return regularInvoices.filter((inv) => {
      const st = getInvoiceStatusComputed(inv)
      if (statusFilter !== 'ALL' && st !== statusFilter) return false
      if (sourceFilter !== 'ALL' && (inv.sourceType || 'Order') !== sourceFilter) return false
      if (fromDate && inv.invoiceDate < fromDate) return false
      if (toDate && inv.invoiceDate > toDate) return false
      if (!q) return true
      const cname = customerMap.get(inv.customerId)?.name.toLowerCase() || ''
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        cname.includes(q) ||
        (inv.sourceNumber?.toLowerCase().includes(q) ?? false) ||
        (inv.orderReference?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [regularInvoices, statusFilter, sourceFilter, fromDate, toDate, search, customerMap])

  const selectedInvoices = useMemo(
    () => regularInvoices.filter((i) => selectedKeys.has(i.id)),
    [regularInvoices, selectedKeys]
  )

  const handleDownloadSinglePDF = (inv: SalesInvoice) => {
    downloadInvoicePDF(inv, customerMap.get(inv.customerId), state.companySettings)
    recordDownload({
      fileName: `${inv.invoiceNumber}.pdf`,
      fileType: 'Invoice PDF',
      module: 'Invoices',
      recordCount: 1,
      downloadKind: 'invoice-pdf',
      payload: inv.id,
    })
    notify('Invoice PDF Downloaded', `${inv.invoiceNumber}.pdf saved & added to Downloads.`)
  }

  const handleBulkPrint = () => {
    if (selectedInvoices.length === 0) {
      notify('Select Invoices', 'Select at least one invoice for bulk printing.', 'warning')
      return
    }
    setBulkProgress({
      title: 'Preparing Print View',
      subtitle: `Rendering ${selectedInvoices.length} invoice(s)...`,
      done: 0,
      total: selectedInvoices.length,
    })
    setViewingInvoice(null)
    setBulkPrintInvoices(selectedInvoices)
    setTimeout(() => {
      setBulkProgress(null)
      window.print()
    }, 350)
  }

  const handleBulkDownloadPDF = async () => {
    if (selectedInvoices.length === 0) {
      notify('Select Invoices', 'Select at least one invoice to download.', 'warning')
      return
    }
    const fname = `fds-bulk-invoices-${toISODate()}.pdf`
    try {
      setBulkProgress({
        title: 'Generating Bulk PDF',
        subtitle: `Building ${selectedInvoices.length} invoice page(s)...`,
        done: 0,
        total: selectedInvoices.length,
      })
      await downloadBulkInvoicesPDF(
        selectedInvoices,
        customerMap,
        state.companySettings,
        fname,
        undefined,
        undefined,
        (done, total) => {
          setBulkProgress({
            title: 'Generating Bulk PDF',
            subtitle: `Building ${total} invoice page(s)...`,
            done,
            total,
          })
        }
      )
      recordDownload({
        fileName: fname,
        fileType: 'Bulk Invoice PDF',
        module: 'Invoices',
        recordCount: selectedInvoices.length,
        downloadKind: 'bulk-invoice-pdf',
        payload: JSON.stringify(selectedInvoices.map((i) => i.id)),
      })
      notify('Bulk PDF Downloaded', `${selectedInvoices.length} invoices bundled into ${fname}.`)
    } finally {
      setBulkProgress(null)
    }
  }

  const handleExportExcel = () => {
    const target = selectedInvoices.length > 0 ? selectedInvoices : filtered
    const rows = target.map((i) => ({
      'Invoice #': i.invoiceNumber,
      Date: i.invoiceDate,
      Customer: customerMap.get(i.customerId)?.name || '',
      'Source Type': i.sourceType || 'Order',
      'Source Ref': i.sourceNumber || i.orderReference || '-',
      Taxable: i.taxableAmount,
      GST: i.cgstTotal + i.sgstTotal + i.igstTotal,
      'Grand Total': i.grandTotal,
      Paid: i.paidAmount,
      Status: getInvoiceStatusComputed(i),
    }))
    const fname = `fds-invoices-${toISODate()}`
    exportToExcel(rows, fname, 'Invoices')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Invoices',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify(rows),
    })
    notify('Invoices Exported', `Exported ${rows.length} invoices to Excel.`)
  }

  const liveViewing = viewingInvoice
    ? state.salesInvoices.find((i) => i.id === viewingInvoice.id) || viewingInvoice
    : null

  const columns: ColumnDef<SalesInvoice>[] = [
    {
      key: 'num',
      header: 'Invoice #',
      sortValue: (i) => i.invoiceNumber,
      render: (i) => <span className="font-mono font-semibold text-navy-900">{i.invoiceNumber}</span>,
    },
    { key: 'date', header: 'Date', sortValue: (i) => i.invoiceDate, render: (i) => formatDate(i.invoiceDate) },
    {
      key: 'cust',
      header: 'Customer',
      sortValue: (i) => customerMap.get(i.customerId)?.name || '',
      render: (i) => {
        const c = customerMap.get(i.customerId)
        return (
          <div>
            <div className="font-medium text-slate-900">{c?.name}</div>
            <div className="text-[11px] font-mono text-slate-500">{c?.gstin || 'Unregistered'}</div>
          </div>
        )
      },
    },
    {
      key: 'src',
      header: 'Original Order / Guide',
      render: (i) => {
        const refNum = i.sourceNumber || i.orderReference
        if (!refNum) return <span className="text-slate-400">Direct</span>
        const isSG = i.sourceType === 'Surgical Guide' || refNum.startsWith('SG-')
        return (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Badge variant={isSG ? 'purple' : 'blue'}>{isSG ? 'Surgical Guide' : 'Order'}</Badge>
            <Link
              to={isSG ? `/surgical-guides?guide=${encodeURIComponent(refNum)}` : `/orders?order=${encodeURIComponent(refNum)}`}
              className="font-mono text-xs font-semibold text-blue-600 hover:underline"
            >
              {refNum}
            </Link>
          </div>
        )
      },
    },
    {
      key: 'total',
      header: 'Amount',
      align: 'right',
      sortValue: (i) => i.grandTotal,
      render: (i) => <span className="font-semibold">{formatINR(i.grandTotal)}</span>,
    },
    {
      key: 'bal',
      header: 'Balance',
      align: 'right',
      render: (i) => {
        const bal = getInvoiceOutstanding(i)
        return <span className={bal > 0 ? 'font-medium text-red-600' : 'text-emerald-700'}>{formatINR(bal)}</span>
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (i) => <StatusBadge status={getInvoiceStatusComputed(i)} />,
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (i) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {can('invoices', 'print') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setBulkPrintInvoices([])
                setViewingInvoice(i)
              }}
            >
              <Printer className="h-3.5 w-3.5" /> View / Print
            </Button>
          )}
          {can('invoices', 'export') && (
            <Button size="sm" variant="ghost" onClick={() => handleDownloadSinglePDF(i)} title="Download PDF">
              <FileDown className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ]

  const bulkInvoiceStatusOptions = useMemo<BulkStatusOption[]>(() => {
    const opts: BulkStatusOption[] = []
    if (can('invoices', 'edit') || can('invoices', 'special')) {
      opts.push(
        { value: 'Paid', label: 'Paid' },
        { value: 'Partially Paid', label: 'Partially Paid' },
        { value: 'Unpaid', label: 'Unpaid' },
        { value: 'Overdue', label: 'Overdue' },
        { value: 'Cancelled', label: 'Cancelled' }
      )
    }
    return opts
  }, [can])

  return (
    <>
      {/* Print-Only Container: Bulk OR Single A4 Invoice */}
      {bulkPrintInvoices.length > 0 ? (
        <div className="hidden print-only">
          {bulkPrintInvoices.map((inv, idx) => (
            <InvoicePrintView
              key={inv.id}
              invoice={inv}
              customer={customerMap.get(inv.customerId)}
              company={state.companySettings}
              format="a4"
              pageBreakAfter={idx < bulkPrintInvoices.length - 1}
            />
          ))}
        </div>
      ) : (
        liveViewing && (
          <div className="hidden print-only">
            <InvoicePrintView
              invoice={liveViewing}
              customer={customerMap.get(liveViewing.customerId)}
              company={state.companySettings}
              format="a4"
            />
          </div>
        )
      )}

      <div className="space-y-4 no-print">
        <PageHeader
          title="Invoices (Centralized GST Billing)"
          subtitle="View, filter, print individual A4 invoices, or bulk print / download multiple invoices linked to Regular Orders (Surgical Guide invoices are managed inside the Surgical Guide page)"
          actions={
            <>
              {can('invoices', 'bulkPrint') && (
                <Button variant="outline" size="sm" onClick={handleBulkPrint} disabled={selectedInvoices.length === 0}>
                  <Layers className="h-3.5 w-3.5" /> Bulk Print ({selectedInvoices.length})
                </Button>
              )}
              {can('invoices', 'export') && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleBulkDownloadPDF}
                    disabled={selectedInvoices.length === 0}
                  >
                    <FileDown className="h-3.5 w-3.5" /> Bulk PDF ({selectedInvoices.length})
                  </Button>
                  <Button variant="accent" size="sm" onClick={handleExportExcel}>
                    <FileDown className="h-3.5 w-3.5" /> Export Excel
                  </Button>
                </>
              )}
            </>
          }
        />

        {/* Filters */}
        <OperationsFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search invoice #, order # or customer..."
          groups={[
            {
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: 'Paid', label: 'Paid' },
                { value: 'Partially Paid', label: 'Partially Paid' },
                { value: 'Unpaid', label: 'Unpaid' },
                { value: 'Overdue', label: 'Overdue' },
                { value: 'Cancelled', label: 'Cancelled' },
              ],
            },
            {
              label: 'Source',
              value: sourceFilter,
              onChange: setSourceFilter,
              options: [
                { value: 'Order', label: 'Regular Orders' },
                { value: 'Direct', label: 'Direct Invoices' },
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
          hasActiveFilters={
            Boolean(search) ||
            statusFilter !== 'ALL' ||
            sourceFilter !== 'ALL' ||
            Boolean(fromDate) ||
            Boolean(toDate)
          }
          onResetAll={() => {
            setSearch('')
            setStatusFilter('ALL')
            setSourceFilter('ALL')
            setDatePreset('')
            setFromDate('')
            setToDate('')
          }}
        />

        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(i) => i.id}
          pageSize={50}
          itemLabel="invoice(s)"
          selectable
          selectedKeys={selectedKeys}
          onSelectionChange={setSelectedKeys}
          bulkBar={
            <BulkStatusBar
              selectedCount={selectedKeys.size}
              totalCount={filtered.length}
              itemLabel="invoice(s)"
              statusOptions={bulkInvoiceStatusOptions}
              onApplyStatus={(status) => {
                bulkUpdateInvoiceStatus(Array.from(selectedKeys), status as InvoicePaymentStatus)
                setSelectedKeys(new Set())
              }}
              onSelectAllFiltered={() => setSelectedKeys(new Set(filtered.map((i) => i.id)))}
              onClearSelection={() => setSelectedKeys(new Set())}
            />
          }
          onRowClick={(i) => {
            setBulkPrintInvoices([])
            setViewingInvoice(i)
          }}
        />
      </div>

      {/* Individual Invoice A4 Preview & Print */}
      <Dialog open={Boolean(liveViewing)} onOpenChange={(o) => !o && setViewingInvoice(null)}>
        <DialogContent className="max-w-5xl bg-slate-100">
          {liveViewing && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-3">
                <div className="text-xs">
                  <strong className="text-navy-900">{liveViewing.invoiceNumber}</strong> • Source:{' '}
                  <strong>{liveViewing.sourceNumber || liveViewing.orderReference || 'Direct'}</strong> •{' '}
                  <StatusBadge status={getInvoiceStatusComputed(liveViewing)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => {
                      setBulkPrintInvoices([])
                      setTimeout(() => window.print(), 60)
                    }}
                  >
                    <Printer className="h-3.5 w-3.5" /> Print A4 Invoice
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDownloadSinglePDF(liveViewing)}>
                    <FileDown className="h-3.5 w-3.5" /> Download PDF
                  </Button>
                </div>
              </div>
              <InvoicePrintView
                invoice={liveViewing}
                customer={customerMap.get(liveViewing.customerId)}
                company={state.companySettings}
                format="a4"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
