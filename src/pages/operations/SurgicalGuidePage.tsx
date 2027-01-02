import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  Edit3,
  FileDown,
  FileText,
  Layers,
  Plus,
  Printer,
  Upload,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { downloadBulkInvoicesPDF, downloadInvoicePDF } from '@/lib/export-utils'
import type { SalesInvoice, SurgicalGuideOrder } from '@/types/erp'
import { BulkStatusBar, type BulkStatusOption } from '@/components/shared/BulkStatusBar'
import { OperationsFilterBar, type DatePresetKey } from '@/components/shared/OperationsFilterBar'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SurgicalGuideInvoicePrintView } from '@/components/sales/SurgicalGuideInvoicePrintView'

export function SurgicalGuidePage() {
  const {
    state,
    can,
    approveSurgicalGuide,
    convertSurgicalGuideToInvoice,
    bulkUpdateSurgicalGuideStatus,
    setBulkProgress,
    recordDownload,
    notify,
  } = useERP()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<SurgicalGuideOrder | null>(null)
  const [bulkPrintList, setBulkPrintList] = useState<SalesInvoice[]>([])
  const [singlePrintInv, setSinglePrintInv] = useState<SalesInvoice | null>(null)
  const [viewingInvoice, setViewingInvoice] = useState<SalesInvoice | null>(null)

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const invoiceMap = useMemo(() => new Map(state.salesInvoices.map((i) => [i.id, i])), [state.salesInvoices])
  const bankAccountMap = useMemo(() => new Map(state.bankAccounts.map((b) => [b.id, b])), [state.bankAccounts])
  const defaultBank = useMemo(() => state.bankAccounts.find((b) => b.isDefault && b.status === 'Active'), [state.bankAccounts])
  const resolveBank = (inv: SalesInvoice) => (inv.bankAccountId ? bankAccountMap.get(inv.bankAccountId) : undefined) || defaultBank

  useEffect(() => {
    const gParam = searchParams.get('guide')
    if (gParam) {
      const found = state.surgicalGuides.find((g) => g.id === gParam || g.guideNumber === gParam)
      if (found) setViewing(found)
    }
  }, [searchParams, state.surgicalGuides])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.surgicalGuides.filter((g) => {
      if (statusFilter !== 'ALL' && g.orderStatus !== statusFilter) return false
      if (fromDate && g.orderDate < fromDate) return false
      if (toDate && g.orderDate > toDate) return false
      if (!q) return true
      const cname = customerMap.get(g.customerId)?.name.toLowerCase() || ''
      return (
        g.guideNumber.toLowerCase().includes(q) ||
        g.patientName.toLowerCase().includes(q) ||
        g.doctorName.toLowerCase().includes(q) ||
        (g.productDescription?.toLowerCase().includes(q) ?? false) ||
        (g.hsnCode?.toLowerCase().includes(q) ?? false) ||
        cname.includes(q)
      )
    })
  }, [state.surgicalGuides, statusFilter, fromDate, toDate, search, customerMap])

  const selectedInvoiced = useMemo(
    () =>
      state.surgicalGuides
        .filter((g) => selectedKeys.has(g.id) && g.invoiceId)
        .map((g) => invoiceMap.get(g.invoiceId!))
        .filter((i): i is SalesInvoice => Boolean(i)),
    [state.surgicalGuides, selectedKeys, invoiceMap]
  )

  const handleBulkPrintInvoices = () => {
    if (selectedInvoiced.length === 0) {
      notify('Select Invoiced Guides', 'Select one or more Invoiced surgical guides to bulk print.', 'warning')
      return
    }
    setBulkProgress({
      title: 'Preparing Print View',
      subtitle: `Rendering ${selectedInvoiced.length} surgical guide invoice(s)...`,
      done: 0,
      total: selectedInvoiced.length,
    })
    setBulkPrintList(selectedInvoiced)
    setSinglePrintInv(null)
    setTimeout(() => {
      setBulkProgress(null)
      window.print()
    }, 350)
  }

  const handleBulkDownloadPDF = async () => {
    if (selectedInvoiced.length === 0) {
      notify('Select Invoiced Guides', 'Select Invoiced surgical guides to download bulk PDF.', 'warning')
      return
    }
    const fname = `fds-surgical-guide-invoices-${toISODate()}.pdf`
    try {
      setBulkProgress({
        title: 'Generating Bulk PDF',
        subtitle: `Building ${selectedInvoiced.length} surgical guide invoice page(s)...`,
        done: 0,
        total: selectedInvoiced.length,
      })
      await downloadBulkInvoicesPDF(
        selectedInvoiced,
        customerMap,
        state.companySettings,
        fname,
        bankAccountMap,
        defaultBank,
        (done, total) => {
          setBulkProgress({
            title: 'Generating Bulk PDF',
            subtitle: `Building ${total} surgical guide invoice page(s)...`,
            done,
            total,
          })
        }
      )
      recordDownload({
        fileName: fname,
        fileType: 'Bulk Invoice PDF',
        module: 'Surgical Guide',
        recordCount: selectedInvoiced.length,
        downloadKind: 'bulk-invoice-pdf',
        payload: JSON.stringify(selectedInvoiced.map((i) => i.id)),
      })
      notify('Bulk PDF Downloaded', `${selectedInvoiced.length} surgical guide invoices saved.`)
    } finally {
      setBulkProgress(null)
    }
  }

  const handlePrintIndividual = (g: SurgicalGuideOrder) => {
    if (!g.invoiceId) return
    const inv = invoiceMap.get(g.invoiceId)
    if (!inv) return
    setBulkPrintList([])
    setSinglePrintInv(inv)
    setTimeout(() => window.print(), 150)
  }

  const handleOpenInvoicePreview = (g: SurgicalGuideOrder) => {
    if (!g.invoiceId) return
    const inv = invoiceMap.get(g.invoiceId)
    if (!inv) return
    setBulkPrintList([])
    setSinglePrintInv(inv)
    setViewingInvoice(inv)
  }

  const handleDownloadSinglePDF = (inv: SalesInvoice) => {
    downloadInvoicePDF(inv, customerMap.get(inv.customerId), state.companySettings, resolveBank(inv))
    recordDownload({
      fileName: `${inv.invoiceNumber}.pdf`,
      fileType: 'Invoice PDF',
      module: 'Surgical Guide',
      recordCount: 1,
      downloadKind: 'invoice-pdf',
      payload: inv.id,
    })
    notify('Invoice PDF Downloaded', `${inv.invoiceNumber}.pdf saved & added to Downloads.`)
  }

  const columns: ColumnDef<SurgicalGuideOrder>[] = [
    {
      key: 'num',
      header: 'Guide #',
      sortValue: (g) => g.guideNumber,
      render: (g) => <span className="font-mono font-semibold text-navy-900">{g.guideNumber}</span>,
    },
    { key: 'date', header: 'Date', sortValue: (g) => g.orderDate, render: (g) => formatDate(g.orderDate) },
    {
      key: 'cust',
      header: 'Customer',
      render: (g) => (
        <div>
          <div className="font-medium text-slate-900">{customerMap.get(g.customerId)?.name || '-'}</div>
          <div className="text-[11px] text-slate-500">Dr. {g.doctorName}</div>
        </div>
      ),
    },
    {
      key: 'prod',
      header: 'Product Description & HSN',
      render: (g) => (
        <div>
          <div className="font-medium text-slate-900">{g.productDescription || g.caseType}</div>
          <div className="text-[11px] text-slate-500">
            HSN: {g.hsnCode || '90211000'} • Patient: {g.patientName}
          </div>
        </div>
      ),
    },
    {
      key: 'amt',
      header: 'Amount + Courier',
      align: 'right',
      render: (g) => (
        <div className="text-xs tabular-nums">
          <div className="font-medium">{formatINR(g.amount)}</div>
          {(g.courierCharges || 0) > 0 && (
            <div className="text-[10px] text-slate-500">+ {formatINR(g.courierCharges)} courier</div>
          )}
        </div>
      ),
    },
    {
      key: 'tot',
      header: 'Total (Incl. GST)',
      align: 'right',
      sortValue: (g) => g.grandTotal,
      render: (g) => <span className="font-semibold tabular-nums">{formatINR(g.grandTotal)}</span>,
    },
    {
      key: 'ost',
      header: 'Order Status',
      render: (g) => <StatusBadge status={g.orderStatus} />,
    },
    {
      key: 'inv',
      header: 'Invoice',
      render: (g) =>
        g.invoiceNumber ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleOpenInvoicePreview(g)
            }}
            className="font-mono text-xs font-semibold text-blue-600 hover:underline"
          >
            {g.invoiceNumber}
          </button>
        ) : (
          <span className="text-slate-400">-</span>
        ),
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (g) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {(g.orderStatus !== 'Invoiced' ? can('surgicalGuides', 'edit') : can('surgicalGuides', 'special')) && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/surgical-guides/${g.id}/edit`)}>
              <Edit3 className="h-3.5 w-3.5" /> Edit
            </Button>
          )}
          {g.orderStatus === 'Draft' && can('surgicalGuides', 'approve') && (
            <Button size="sm" variant="success" onClick={() => approveSurgicalGuide(g.id)}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
            </Button>
          )}
          {g.orderStatus === 'Approved' && can('surgicalGuides', 'generateInvoice') && (
            <Button
              size="sm"
              variant="accent"
              onClick={() => {
                convertSurgicalGuideToInvoice(g.id)
              }}
            >
              <FileText className="h-3.5 w-3.5" /> Invoice
            </Button>
          )}
          {g.invoiceId && can('surgicalGuides', 'print') && (
            <Button size="sm" variant="outline" onClick={() => handlePrintIndividual(g)}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          )}
        </div>
      ),
    },
  ]

  const bulkGuideStatusOptions = useMemo<BulkStatusOption[]>(() => {
    const opts: BulkStatusOption[] = []
    if (can('surgicalGuides', 'approve')) opts.push({ value: 'Approved', label: 'Approved' })
    if (can('surgicalGuides', 'generateInvoice')) opts.push({ value: 'Invoiced', label: 'Invoiced' })
    return opts
  }, [can])

  return (
    <>
      {bulkPrintList.length > 0 ? (
        <div className="hidden print-only">
          {bulkPrintList.map((inv, idx) => (
            <SurgicalGuideInvoicePrintView
              key={inv.id}
              invoice={inv}
              customer={customerMap.get(inv.customerId)}
              company={state.companySettings}
              bankAccount={resolveBank(inv)}
              pageBreakAfter={idx < bulkPrintList.length - 1}
            />
          ))}
        </div>
      ) : (
        singlePrintInv && (
          <div className="hidden print-only">
            <SurgicalGuideInvoicePrintView
              invoice={singlePrintInv}
              customer={customerMap.get(singlePrintInv.customerId)}
              company={state.companySettings}
              bankAccount={resolveBank(singlePrintInv)}
            />
          </div>
        )
      )}

      <div className="no-print space-y-4">
        <PageHeader
          title="Surgical Guide Orders (SG Series)"
          subtitle="Independent SG-0001 numbering linked to Surgical Guide Products master with courier charges and A4 invoicing"
          actions={
            <>
              {can('surgicalGuides', 'import') && (
                <Button variant="outline" size="sm" onClick={() => navigate('/surgical-guides/import')}>
                  <Upload className="h-3.5 w-3.5" /> Import Excel
                </Button>
              )}
              {can('surgicalGuides', 'bulkPrint') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkPrintInvoices}
                  disabled={selectedInvoiced.length === 0}
                >
                  <Layers className="h-3.5 w-3.5" /> Bulk Print ({selectedInvoiced.length})
                </Button>
              )}
              {can('surgicalGuides', 'export') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkDownloadPDF}
                  disabled={selectedInvoiced.length === 0}
                >
                  <FileDown className="h-3.5 w-3.5" /> Bulk PDF ({selectedInvoiced.length})
                </Button>
              )}
              {can('surgicalGuides', 'add') && (
                <Button variant="accent" size="sm" onClick={() => navigate('/surgical-guides/new')}>
                  <Plus className="h-3.5 w-3.5" /> Add New Surgical Guide
                </Button>
              )}
            </>
          }
        />

        <OperationsFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search guide #, customer, product, HSN or patient..."
          groups={[
            {
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: 'Draft', label: 'Draft' },
                { value: 'Approved', label: 'Approved' },
                { value: 'Invoiced', label: 'Invoiced' },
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
            Boolean(search) || statusFilter !== 'ALL' || Boolean(fromDate) || Boolean(toDate)
          }
          onResetAll={() => {
            setSearch('')
            setStatusFilter('ALL')
            setDatePreset('')
            setFromDate('')
            setToDate('')
          }}
        />

        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(g) => g.id}
          pageSize={50}
          itemLabel="surgical guide(s)"
          selectable
          selectedKeys={selectedKeys}
          onSelectionChange={setSelectedKeys}
          bulkBar={
            <BulkStatusBar
              selectedCount={selectedKeys.size}
              totalCount={filtered.length}
              itemLabel="surgical guide(s)"
              statusOptions={bulkGuideStatusOptions}
              onApplyStatus={(status) => {
                bulkUpdateSurgicalGuideStatus(
                  Array.from(selectedKeys),
                  status as SurgicalGuideOrder['orderStatus']
                )
                setSelectedKeys(new Set())
              }}
              onSelectAllFiltered={() => setSelectedKeys(new Set(filtered.map((g) => g.id)))}
              onClearSelection={() => setSelectedKeys(new Set())}
            />
          }
          onRowClick={(g) => setViewing(g)}
        />
      </div>

      {/* Details Modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewing.guideNumber}</span>
                  <StatusBadge status={viewing.orderStatus} />
                </DialogTitle>
                <DialogDescription>
                  {customerMap.get(viewing.customerId)?.name} • {formatDate(viewing.orderDate)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 rounded-lg border bg-slate-50 p-3">
                  <div className="col-span-2"><span className="text-slate-500">Product Description:</span> <strong>{viewing.productDescription || viewing.caseType}</strong></div>
                  <div><span className="text-slate-500">HSN Code:</span> <strong className="font-mono">{viewing.hsnCode || '90211000'}</strong></div>
                  <div><span className="text-slate-500">Patient:</span> <strong>{viewing.patientName}</strong></div>
                  <div><span className="text-slate-500">Doctor:</span> <strong>{viewing.doctorName}</strong></div>
                  <div><span className="text-slate-500">Amount:</span> <strong>{formatINR(viewing.amount)}</strong></div>
                  <div><span className="text-slate-500">Courier Charges:</span> <strong>{formatINR(viewing.courierCharges || 0)}</strong></div>
                  <div><span className="text-slate-500">Taxable Total:</span> <strong>{formatINR(viewing.taxableAmount)}</strong></div>
                </div>
                <div className="flex justify-between rounded border p-3 font-semibold text-navy-900">
                  <span>Grand Total ({viewing.includeGst ? `Incl. ${viewing.gstRate}% GST` : 'Excl. GST'})</span>
                  <span>{formatINR(viewing.grandTotal)}</span>
                </div>
                <div className="flex justify-end gap-2">
                  {viewing.orderStatus === 'Draft' && can('surgicalGuides', 'approve') && (
                    <Button size="sm" variant="success" onClick={() => { approveSurgicalGuide(viewing.id); setViewing(null) }}>
                      Approve Guide
                    </Button>
                  )}
                  {viewing.orderStatus === 'Approved' && can('surgicalGuides', 'generateInvoice') && (
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={() => {
                        convertSurgicalGuideToInvoice(viewing.id)
                        setViewing(null)
                      }}
                    >
                      Generate Invoice
                    </Button>
                  )}
                  {viewing.invoiceId && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const target = viewing
                        setViewing(null)
                        handleOpenInvoicePreview(target)
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> View / Print Invoice ({viewing.invoiceNumber})
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* In-Page Surgical Guide Invoice Preview, Print & PDF (stays inside Surgical Guides module) */}
      <Dialog open={Boolean(viewingInvoice)} onOpenChange={(o) => !o && setViewingInvoice(null)}>
        <DialogContent className="max-w-5xl bg-slate-100">
          {viewingInvoice && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-3">
                <div className="text-xs">
                  <strong className="text-navy-900">{viewingInvoice.invoiceNumber}</strong> • Surgical Guide:{' '}
                  <strong>{viewingInvoice.sourceNumber || viewingInvoice.orderReference || '-'}</strong>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => {
                      setBulkPrintList([])
                      setSinglePrintInv(viewingInvoice)
                      setTimeout(() => window.print(), 60)
                    }}
                  >
                    <Printer className="h-3.5 w-3.5" /> Print A4 Invoice
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDownloadSinglePDF(viewingInvoice)}>
                    <FileDown className="h-3.5 w-3.5" /> Download PDF
                  </Button>
                </div>
              </div>
              <SurgicalGuideInvoicePrintView
                invoice={viewingInvoice}
                customer={customerMap.get(viewingInvoice.customerId)}
                company={state.companySettings}
                bankAccount={resolveBank(viewingInvoice)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
