import React, { useMemo, useState } from 'react'
import { Download, Eye, FileSpreadsheet, History, Search, XCircle } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { ImportFeedItem, ImportFeedStatus, ImportType } from '@/types/erp'
import { downloadValidationReportExcel, exportToExcel } from '@/lib/export-utils'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

const IMPORT_TYPES: ImportType[] = [
  'Orders',
  'Purchases',
  'Credit Notes',
  'Debit Notes',
  'Products',
  'Customers',
  'Vendors',
  'Product Groups',
  'Product Subgroups',
  'Surgical Guides',
  'Surgical Guide Products',
]

const IMPORT_STATUSES: ImportFeedStatus[] = [
  'Pending',
  'Processing',
  'Completed',
  'Completed with Errors',
  'Failed',
]

export function ImportFeedsPage() {
  const { state, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [userFilter, setUserFilter] = useState('ALL')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const [viewing, setViewing] = useState<ImportFeedItem | null>(null)
  const [detailTab, setDetailTab] = useState<'overview' | 'success' | 'failed'>('overview')

  const uploaders = useMemo(
    () => Array.from(new Set(state.importFeeds.map((f) => f.uploadedBy))),
    [state.importFeeds]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.importFeeds.filter((f) => {
      if (typeFilter !== 'ALL' && f.importType !== typeFilter) return false
      if (statusFilter !== 'ALL' && f.status !== statusFilter) return false
      if (userFilter !== 'ALL' && f.uploadedBy !== userFilter) return false
      const datePart = f.uploadedAt.slice(0, 10)
      if (fromDate && datePart < fromDate) return false
      if (toDate && datePart > toDate) return false
      if (!q) return true
      return (
        f.id.toLowerCase().includes(q) ||
        f.importType.toLowerCase().includes(q) ||
        f.uploadedFileName.toLowerCase().includes(q) ||
        f.uploadedBy.toLowerCase().includes(q)
      )
    })
  }, [state.importFeeds, typeFilter, statusFilter, userFilter, fromDate, toDate, search])

  const openDetails = (item: ImportFeedItem, initialTab: 'overview' | 'success' | 'failed' = 'overview') => {
    setDetailTab(initialTab)
    setViewing(item)
  }

  const downloadOriginal = (item: ImportFeedItem) => {
    const rows = item.originalRows.length > 0 ? item.originalRows : [{ Info: 'No raw rows archived' }]
    const fname = `${item.id}-original-${item.importType.toLowerCase().replace(/\s+/g, '-')}`
    exportToExcel(rows, fname, 'OriginalUpload')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Import Feeds',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'OriginalUpload' }),
    })
    notify('Original File Downloaded', `${fname}.xlsx downloaded.`)
  }

  const downloadValidation = (item: ImportFeedItem) => {
    const allSnaps = [...item.successfulRows, ...item.failedRows].sort((a, b) => a.rowNumber - b.rowNumber)
    const fname = `${item.id}-validation-report`
    downloadValidationReportExcel(allSnaps, item.importType, fname)
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Import Feeds',
      recordCount: allSnaps.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({
        rows: allSnaps.map((r) => ({ Row: r.rowNumber, Status: r.status.toUpperCase(), Reason: r.reason || 'Valid', ...r.raw })),
        sheetName: 'ValidationReport',
      }),
    })
    notify('Validation Report Downloaded', `${fname}.xlsx downloaded.`)
  }

  const downloadErrors = (item: ImportFeedItem) => {
    if (item.failedRows.length === 0) return
    const rows = item.failedRows.map((r) => ({
      Row: r.rowNumber,
      Status: r.status.toUpperCase(),
      Reason: r.reason || 'Failed',
      ...r.raw,
    }))
    const fname = `${item.id}-error-report`
    exportToExcel(rows, fname, 'ImportErrors')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Import Error Report',
      module: 'Import Feeds',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'ImportErrors' }),
    })
    notify('Error Report Downloaded', `${fname}.xlsx downloaded.`, 'warning')
  }

  const columns: ColumnDef<ImportFeedItem>[] = [
    {
      key: 'id',
      header: 'Import ID',
      sortValue: (f) => f.id,
      render: (f) => <span className="font-mono font-semibold text-navy-900">{f.id}</span>,
    },
    {
      key: 'type',
      header: 'Import Type',
      sortValue: (f) => f.importType,
      render: (f) => <Badge variant="blue">{f.importType}</Badge>,
    },
    {
      key: 'file',
      header: 'Uploaded File Name',
      sortValue: (f) => f.uploadedFileName,
      render: (f) => (
        <div className="flex items-center gap-1.5">
          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span className="max-w-[190px] truncate font-mono text-xs">{f.uploadedFileName}</span>
        </div>
      ),
    },
    {
      key: 'user',
      header: 'Uploaded By',
      sortValue: (f) => f.uploadedBy,
      render: (f) => <span className="text-xs font-medium text-slate-800">{f.uploadedBy}</span>,
    },
    {
      key: 'time',
      header: 'Upload Date & Time',
      sortValue: (f) => f.uploadedAt,
      render: (f) => <span className="font-mono text-xs text-slate-500">{f.uploadedAt}</span>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      sortValue: (f) => f.totalRecords,
      render: (f) => <span className="font-medium tabular-nums">{f.totalRecords}</span>,
    },
    {
      key: 'success',
      header: 'Success',
      align: 'right',
      sortValue: (f) => f.successfulRecords,
      render: (f) => (
        <button
          type="button"
          onClick={() => openDetails(f, 'success')}
          className="font-semibold text-emerald-700 hover:underline tabular-nums"
          title="View Successful Records"
        >
          {f.successfulRecords}
        </button>
      ),
    },
    {
      key: 'failed',
      header: 'Failed',
      align: 'right',
      sortValue: (f) => f.failedRecords,
      render: (f) => (
        <button
          type="button"
          onClick={() => openDetails(f, 'failed')}
          className={`font-semibold tabular-nums ${f.failedRecords > 0 ? 'text-red-600 hover:underline' : 'text-slate-400'}`}
          title="View Failed Records"
        >
          {f.failedRecords}
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Import Status',
      sortValue: (f) => f.status,
      render: (f) => <StatusBadge status={f.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (f) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => openDetails(f, 'overview')} title="View Import Details">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => downloadOriginal(f)} title="Download Original File">
            Orig
          </Button>
          <Button size="sm" variant="outline" onClick={() => downloadValidation(f)} title="Download Validation Report">
            Val
          </Button>
          {f.failedRecords > 0 && (
            <Button size="sm" variant="outline" onClick={() => downloadErrors(f)} title="Download Error Report">
              <XCircle className="h-3.5 w-3.5 text-red-600" />
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Import Feeds"
        subtitle="Centralized background Excel import monitor across all ERP modules with validation and error reports."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Total Import Jobs</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{state.importFeeds.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Completed Cleanly</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {state.importFeeds.filter((f) => f.status === 'Completed').length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Completed with Errors</div>
            <div className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
              {state.importFeeds.filter((f) => f.status === 'Completed with Errors').length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Failed Imports</div>
            <div className="mt-1 text-2xl font-bold text-red-600 tabular-nums">
              {state.importFeeds.filter((f) => f.status === 'Failed').length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search Import ID, file name, or user..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-44">
          <option value="ALL">All Import Types</option>
          {IMPORT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="ALL">All Statuses</option>
          {IMPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Select value={userFilter} onChange={(e) => setUserFilter(e.target.value)} className="w-40">
          <option value="ALL">All Users</option>
          {uploaders.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </Select>
        <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36" />
        <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36" />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(f) => f.id}
        pageSize={10}
        emptyMessage="No import feeds match the selected filters."
      />

      {/* Import Details Modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-4xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <History className="h-4 w-4 text-navy-900" />
                  <span>
                    {viewing.id} — {viewing.importType} Import
                  </span>
                  <StatusBadge status={viewing.status} />
                </DialogTitle>
                <DialogDescription>
                  File: {viewing.uploadedFileName} • Uploaded by {viewing.uploadedBy} on {viewing.uploadedAt}
                </DialogDescription>
              </DialogHeader>

              <Tabs value={detailTab} onValueChange={(v) => setDetailTab(v as typeof detailTab)}>
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="success">Successful Records ({viewing.successfulRows.length})</TabsTrigger>
                  <TabsTrigger value="failed">Failed Records ({viewing.failedRows.length})</TabsTrigger>
                </TabsList>
              </Tabs>

              {detailTab === 'overview' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="text-slate-500">Total Records</div>
                      <div className="mt-1 text-lg font-bold">{viewing.totalRecords}</div>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                      <div className="text-emerald-700">Successful</div>
                      <div className="mt-1 text-lg font-bold text-emerald-700">{viewing.successfulRecords}</div>
                    </div>
                    <div className="rounded-lg border border-red-200 bg-red-50/50 p-3">
                      <div className="text-red-700">Failed</div>
                      <div className="mt-1 text-lg font-bold text-red-700">{viewing.failedRecords}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="text-slate-500">Status</div>
                      <div className="mt-1">
                        <StatusBadge status={viewing.status} />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => downloadOriginal(viewing)}>
                      <Download className="h-3.5 w-3.5" /> Download Original File
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => downloadValidation(viewing)}>
                      <Download className="h-3.5 w-3.5" /> Download Validation Report
                    </Button>
                    {viewing.failedRows.length > 0 && (
                      <Button size="sm" variant="outline" onClick={() => downloadErrors(viewing)}>
                        <Download className="h-3.5 w-3.5 text-red-600" /> Download Error Report
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {detailTab === 'success' && (
                <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600">
                      <tr className="border-b">
                        <th className="p-2.5 text-left">Row #</th>
                        <th className="p-2.5 text-left">Record Summary</th>
                        <th className="p-2.5 text-left">Raw Data Preview</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {viewing.successfulRows.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="p-6 text-center text-slate-400">
                            No successful records in this import.
                          </td>
                        </tr>
                      ) : (
                        viewing.successfulRows.map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="p-2.5 font-mono">{r.rowNumber}</td>
                            <td className="p-2.5 font-medium text-emerald-800">{r.summaryLabel}</td>
                            <td className="p-2.5 font-mono text-[11px] text-slate-500">{JSON.stringify(r.raw)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {detailTab === 'failed' && (
                <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600">
                      <tr className="border-b">
                        <th className="p-2.5 text-left">Row #</th>
                        <th className="p-2.5 text-left">Type</th>
                        <th className="p-2.5 text-left">Failure Reason</th>
                        <th className="p-2.5 text-left">Record</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {viewing.failedRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-slate-400">
                            No failed rows! All records imported cleanly.
                          </td>
                        </tr>
                      ) : (
                        viewing.failedRows.map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="p-2.5 font-mono">{r.rowNumber}</td>
                            <td className="p-2.5">
                              <StatusBadge status={r.status} />
                            </td>
                            <td className="p-2.5 text-red-700">{r.reason}</td>
                            <td className="p-2.5 font-medium text-slate-700">{r.summaryLabel}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
