import React, { useMemo, useState } from 'react'
import { Download, FileCode2, FileSpreadsheet, FileText, FolderDown, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { DownloadItem } from '@/types/erp'
import {
  downloadBulkInvoicesPDF,
  downloadExcelTemplate,
  downloadInvoicePDF,
  downloadTextFile,
  exportToExcel,
} from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'

export function DownloadsPage() {
  const { state, notify } = useERP()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const invoiceMap = useMemo(() => new Map(state.salesInvoices.map((i) => [i.id, i])), [state.salesInvoices])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.downloads.filter((item) => {
      if (typeFilter !== 'ALL' && item.fileType !== typeFilter) return false
      if (!q) return true
      return (
        item.fileName.toLowerCase().includes(q) ||
        item.fileType.toLowerCase().includes(q) ||
        item.module.toLowerCase().includes(q) ||
        item.generatedBy.toLowerCase().includes(q)
      )
    })
  }, [state.downloads, search, typeFilter])

  const handleDownloadAgain = (item: DownloadItem) => {
    try {
      if (item.downloadKind === 'invoice-pdf') {
        const inv = invoiceMap.get(item.payload)
        if (!inv) {
          notify('File Unavailable', 'Source invoice could not be found.', 'warning')
          return
        }
        downloadInvoicePDF(inv, customerMap.get(inv.customerId), state.companySettings)
        notify('Downloaded Again', item.fileName, 'success')
        return
      }

      if (item.downloadKind === 'bulk-invoice-pdf') {
        const ids = JSON.parse(item.payload) as string[]
        const invoices = ids.map((id) => invoiceMap.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
        if (invoices.length === 0) {
          notify('File Unavailable', 'Source invoices are no longer available.', 'warning')
          return
        }
        downloadBulkInvoicesPDF(invoices, customerMap, state.companySettings, item.fileName)
        notify('Downloaded Again', item.fileName, 'success')
        return
      }

      if (item.downloadKind === 'excel-json') {
        const parsed = JSON.parse(item.payload) as { rows: Array<Record<string, unknown>>; sheetName?: string }
        const sheetName = parsed.sheetName || 'Export'
        const isTemplateOrValidation =
          item.fileName.toLowerCase().includes('template') ||
          sheetName === 'Template' ||
          sheetName === 'ImportTemplate' ||
          sheetName === 'ValidationReport'
        if (isTemplateOrValidation) {
          downloadExcelTemplate(parsed.rows || [], item.fileName, sheetName)
        } else {
          exportToExcel(parsed.rows || [], item.fileName, sheetName)
        }
        notify('Downloaded Again', item.fileName, 'success')
        return
      }

      if (item.downloadKind === 'text') {
        const mime =
          item.fileType === 'Tally XML'
            ? 'application/xml;charset=utf-8'
            : 'text/csv;charset=utf-8'
        downloadTextFile(item.payload, item.fileName, mime)
        notify('Downloaded Again', item.fileName, 'success')
      }
    } catch {
      notify('Download Failed', 'Stored file payload could not be reconstructed.', 'error')
    }
  }

  const getTypeIcon = (fileType: DownloadItem['fileType']) => {
    if (fileType === 'Tally XML') return <FileCode2 className="h-4 w-4 text-purple-600" />
    if (fileType === 'Invoice PDF' || fileType === 'Bulk Invoice PDF') return <FileText className="h-4 w-4 text-red-600" />
    return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
  }

  const fileTypes: DownloadItem['fileType'][] = [
    'Invoice PDF',
    'Bulk Invoice PDF',
    'Excel Export',
    'CSV Export',
    'Tally XML',
    'Report',
    'Import Error Report',
  ]

  const columns: ColumnDef<DownloadItem>[] = [
    {
      key: 'fileName',
      header: 'File Name',
      sortValue: (d) => d.fileName,
      render: (d) => (
        <div className="flex items-center gap-2.5">
          {getTypeIcon(d.fileType)}
          <div>
            <div className="font-mono text-xs font-semibold text-slate-900">{d.fileName}</div>
            <div className="text-[11px] text-slate-500">
              {d.module} {d.recordCount != null ? `• ${d.recordCount} records` : ''}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'fileType',
      header: 'File Type',
      sortValue: (d) => d.fileType,
      render: (d) => (
        <Badge
          variant={
            d.fileType === 'Import Error Report'
              ? 'red'
              : d.fileType === 'Tally XML'
                ? 'purple'
                : d.fileType.includes('PDF')
                  ? 'blue'
                  : 'green'
          }
        >
          {d.fileType}
        </Badge>
      ),
    },
    {
      key: 'generatedAt',
      header: 'Generated Date & Time',
      sortValue: (d) => d.generatedAt,
      render: (d) => <span className="font-mono text-xs text-slate-600">{d.generatedAt}</span>,
    },
    {
      key: 'generatedBy',
      header: 'Generated By',
      sortValue: (d) => d.generatedBy,
      render: (d) => <span className="text-xs font-medium text-slate-800">{d.generatedBy}</span>,
    },
    {
      key: 'actions',
      header: 'Download',
      align: 'right',
      render: (d) => (
        <Button size="sm" variant="outline" onClick={() => handleDownloadAgain(d)} disabled={!d.payload}>
          <Download className="h-3.5 w-3.5" /> Download Again
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Downloads"
        subtitle="Centralized archive of generated Invoice PDFs, Bulk PDFs, Excel/CSV exports, Tally XML files, Reports, and Import Error Reports."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Total Generated Files</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{state.downloads.length}</div>
            </div>
            <div className="rounded-lg bg-navy-900/10 p-2.5 text-navy-900">
              <FolderDown className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">PDF Invoices</div>
              <div className="text-2xl font-bold text-blue-700 tabular-nums">
                {state.downloads.filter((d) => d.fileType.includes('PDF')).length}
              </div>
            </div>
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
              <FileText className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Tally XML Exports</div>
              <div className="text-2xl font-bold text-purple-700 tabular-nums">
                {state.downloads.filter((d) => d.fileType === 'Tally XML').length}
              </div>
            </div>
            <div className="rounded-lg bg-purple-50 p-2.5 text-purple-600">
              <FileCode2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Excel / CSV / Reports</div>
              <div className="text-2xl font-bold text-emerald-700 tabular-nums">
                {state.downloads.filter((d) => ['Excel Export', 'CSV Export', 'Report'].includes(d.fileType)).length}
              </div>
            </div>
            <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by file name, module, or user..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-52">
          <option value="ALL">All File Types</option>
          {fileTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(d) => d.id}
        emptyMessage="No generated downloads yet. Export a report, invoice PDF, or Tally XML to see it here."
      />
    </div>
  )
}
