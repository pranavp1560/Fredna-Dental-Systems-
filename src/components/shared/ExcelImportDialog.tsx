import React, { useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { downloadExcelTemplate, exportToExcel, parseExcelFile } from '@/lib/export-utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface ImportValidatedRow<T> {
  rowNumber: number
  raw: Record<string, unknown>
  status: 'valid' | 'duplicate' | 'invalid'
  reason?: string
  parsed?: T
  summaryLabel: string
}

interface ExcelImportDialogProps<T> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  templateFilename: string
  templateSampleRows: Array<Record<string, string | number>>
  moduleName: string
  validateRows: (rows: Record<string, unknown>[]) => ImportValidatedRow<T>[]
  onConfirmImport: (validItems: T[]) => number
}

export function ExcelImportDialog<T>({
  open,
  onOpenChange,
  title,
  description,
  templateFilename,
  templateSampleRows,
  moduleName,
  validateRows,
  onConfirmImport,
}: ExcelImportDialogProps<T>) {
  const { state, recordDownload, notify } = useERP()
  const [validated, setValidated] = useState<ImportValidatedRow<T>[]>([])
  const [fileName, setFileName] = useState('')
  const [importing, setImporting] = useState(false)

  const validRows = validated.filter((r) => r.status === 'valid' && r.parsed !== undefined)
  const failedRows = validated.filter((r) => r.status !== 'valid')

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    try {
      const rawRows = await parseExcelFile(file)
      const results = validateRows(rawRows)
      setValidated(results)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read the uploaded Excel/CSV file.'
      notify('Invalid File', msg, 'error')
    }
  }

  const handleDownloadTemplate = () => {
    downloadExcelTemplate(templateSampleRows, templateFilename, 'Template')
    recordDownload({
      fileName: `${templateFilename}.xlsx`,
      fileType: 'Excel Export',
      module: moduleName,
      recordCount: templateSampleRows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify(templateSampleRows),
    })
    notify('Template Downloaded', `${templateFilename}.xlsx downloaded.`)
  }

  const handleDownloadErrors = (rowsToExport = failedRows) => {
    if (rowsToExport.length === 0) return
    const errRows = rowsToExport.map((r) => ({
      'Row #': r.rowNumber,
      Status: r.status.toUpperCase(),
      Reason: r.reason || 'Validation failed',
      ...r.raw,
    }))
    const fname = `${templateFilename}-errors`
    exportToExcel(errRows, fname, 'ImportErrors')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Import Error Report',
      module: moduleName,
      recordCount: errRows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify(errRows),
    })
    notify('Import Error Report Saved', `${errRows.length} failed rows exported and logged in Downloads.`, 'warning')
  }

  const handleImport = () => {
    if (validRows.length === 0) return
    setImporting(true)
    try {
      const count = onConfirmImport(validRows.map((r) => r.parsed as T))
      if (failedRows.length > 0 && state.companySettings.autoDownloadImportErrors) {
        handleDownloadErrors(failedRows)
      }
      notify(
        'Import Completed',
        `Imported ${count} valid records${failedRows.length > 0 ? ` (${failedRows.length} skipped)` : ''}.`
      )
      setValidated([])
      setFileName('')
      onOpenChange(false)
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setValidated([])
          setFileName('')
        }
        onOpenChange(o)
      }}
    >
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          {/* Step 1 & 2 Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleDownloadTemplate}>
                <Download className="h-3.5 w-3.5" /> Download Excel Template
              </Button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-blue-300 bg-white px-3 py-1.5 font-medium text-blue-700 hover:bg-blue-50">
                <Upload className="h-3.5 w-3.5" />
                <span>{fileName ? `Selected: ${fileName}` : 'Upload Excel / CSV File'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <div className="text-[11px] text-slate-500">
              Supports `.xlsx`, `.xls`, `.csv` with automatic duplicate & error checks
            </div>
          </div>

          {/* Summary Strip */}
          {validated.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  Total Rows: <strong>{validated.length}</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Valid: {validRows.length}
                </span>
                <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                  <XCircle className="h-3.5 w-3.5" /> Failed / Duplicate: {failedRows.length}
                </span>
              </div>
              {failedRows.length > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={() => handleDownloadErrors()}>
                  <FileSpreadsheet className="h-3.5 w-3.5 text-red-600" /> Download Error Report
                </Button>
              )}
            </div>
          )}

          {/* Preview Table */}
          {validated.length > 0 ? (
            <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="sticky top-0 border-b bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-2 text-center w-14">Row</th>
                    <th className="p-2 text-left">Record Preview</th>
                    <th className="p-2 text-center w-28">Validation</th>
                    <th className="p-2 text-left">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {validated.map((row) => (
                    <tr key={row.rowNumber} className={row.status !== 'valid' ? 'bg-red-50/50' : ''}>
                      <td className="p-2 text-center font-mono text-slate-500">{row.rowNumber}</td>
                      <td className="p-2 font-medium text-slate-900">{row.summaryLabel}</td>
                      <td className="p-2 text-center">
                        {row.status === 'valid' ? (
                          <Badge variant="green">Valid</Badge>
                        ) : row.status === 'duplicate' ? (
                          <Badge variant="orange">Duplicate</Badge>
                        ) : (
                          <Badge variant="red">Invalid</Badge>
                        )}
                      </td>
                      <td className="p-2 text-slate-600">
                        {row.status === 'valid' ? 'Ready to import' : row.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 py-10 text-slate-500">
              <AlertTriangle className="mb-2 h-6 w-6 text-slate-400" />
              <div className="font-medium text-slate-700">No file uploaded yet</div>
              <div className="text-[11px]">Download the Excel template, fill rows, and upload to preview validation.</div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={validRows.length === 0 || importing}
              onClick={handleImport}
            >
              Import {validRows.length} Valid {validRows.length === 1 ? 'Record' : 'Records'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
