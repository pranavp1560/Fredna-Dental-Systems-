import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  History,
  Loader2,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { ImportFeedRowSnapshot, ImportType, ModuleKey } from '@/types/erp'
import {
  downloadMultiSheetExcelTemplate,
  downloadValidationReportExcel,
  parseExcelFile,
  parseValidationReportFile,
} from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export interface ValidatedImportRow<T> extends ImportFeedRowSnapshot {
  parsed?: T
}

export interface InstructionColumnDef {
  Column: string
  Required: string
  Format: string
  Example: string
  Notes: string
}

interface ThreeStepImportPageProps<T> {
  sectionLabel: string
  backLabel: string
  backPath: string
  title: string
  subtitle: string
  importType: ImportType
  moduleKey: ModuleKey
  templateFilename: string
  templateSampleRows: Array<Record<string, string | number>>
  instructionRows: InstructionColumnDef[]
  validationRules: string[]
  validateRows: (rows: Record<string, unknown>[]) => ValidatedImportRow<T>[]
  renderValidationSummary?: (rows: ValidatedImportRow<T>[]) => React.ReactNode
  onConfirmImport: (validItems: T[], onFailedItems?: (failed: T[]) => void) => number | Promise<number>
}

export function ThreeStepImportPage<T>({
  sectionLabel,
  backLabel,
  backPath,
  title,
  subtitle,
  importType,
  moduleKey,
  templateFilename,
  templateSampleRows,
  instructionRows,
  validationRules,
  validateRows,
  renderValidationSummary,
  onConfirmImport,
}: ThreeStepImportPageProps<T>) {
  const navigate = useNavigate()
  const { recordDownload, createImportFeed, updateImportFeedStatus, notify } = useERP()

  // Step 2 state
  const [step2File, setStep2File] = useState<File | null>(null)
  const [step2RawRows, setStep2RawRows] = useState<Record<string, unknown>[]>([])
  const [step2Validated, setStep2Validated] = useState<ValidatedImportRow<T>[] | null>(null)
  const [step2Error, setStep2Error] = useState('')

  // Step 3 state
  const [step3FileName, setStep3FileName] = useState('')
  const [step3RejectedReason, setStep3RejectedReason] = useState('')
  const [step3Rows, setStep3Rows] = useState<ValidatedImportRow<T>[] | null>(null)
  const [step3RawRows, setStep3RawRows] = useState<Record<string, unknown>[]>([])
  const [bgProgress, setBgProgress] = useState<number>(0)
  const [bgStatus, setBgStatus] = useState<'idle' | 'Pending' | 'Processing' | 'Completed' | 'Completed with Errors' | 'Failed'>('idle')
  const [lastFeedId, setLastFeedId] = useState('')
  const [retryItems, setRetryItems] = useState<T[]>([])

  const handleDownloadTemplate = () => {
    downloadMultiSheetExcelTemplate(templateSampleRows, instructionRows, templateFilename, 'Template')
    recordDownload({
      fileName: `${templateFilename}.xlsx`,
      fileType: 'Excel Export',
      module: importType,
      recordCount: templateSampleRows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows: templateSampleRows, sheetName: 'Template' }),
    })
    notify('Template Downloaded', `${templateFilename}.xlsx (Template + Instructions) downloaded.`)
  }

  const handleStep2FilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setStep2File(file)
    setStep2Validated(null)
    setStep2Error('')
    try {
      const rows = await parseExcelFile(file)
      if (rows.length === 0) {
        setStep2Error('Uploaded workbook contains no data rows.')
        setStep2RawRows([])
        return
      }
      setStep2RawRows(rows)
    } catch {
      setStep2Error('Could not read Excel/CSV file. Please upload a valid .xlsx, .xls, or .csv file.')
      setStep2RawRows([])
    }
  }

  const handleRunValidation = () => {
    if (!step2File || step2RawRows.length === 0) {
      notify('No File Selected', 'Upload an Excel file in Step 2 before validating.', 'warning')
      return
    }
    const results = validateRows(step2RawRows)
    setStep2Validated(results)
    const validCount = results.filter((r) => r.status === 'valid').length
    const failCount = results.length - validCount
    if (failCount === 0) {
      notify('Validation Passed', `All ${validCount} rows passed validation. Download the report to proceed to Step 3.`)
    } else {
      notify('Validation Finished', `${validCount} valid rows, ${failCount} failed/duplicate rows.`, 'warning')
    }
  }

  const handleDownloadValidationReport = () => {
    if (!step2Validated) return
    const fname = `${templateFilename}-validation-report`
    downloadValidationReportExcel(step2Validated, importType, fname)
    const failCount = step2Validated.filter((r) => r.status !== 'valid').length
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: failCount > 0 ? 'Import Error Report' : 'Excel Export',
      module: importType,
      recordCount: step2Validated.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({
        rows: step2Validated.map((r) => ({
          Row: r.rowNumber,
          Status: r.status.toUpperCase(),
          Reason: r.reason || 'Valid',
          ...r.raw,
        })),
        sheetName: 'ValidationReport',
      }),
    })
    notify('Validation Report Downloaded', `Upload "${fname}.xlsx" in Step 3 to import.`)
  }

  const handleStep3FilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setStep3FileName(file.name)
    setStep3RejectedReason('')
    setStep3Rows(null)
    setBgStatus('idle')
    setBgProgress(0)

    try {
      const check = await parseValidationReportFile(file, importType)
      if (!check.ok) {
        setStep3RejectedReason(check.reason || 'Only validated files from Step 2 are accepted.')
        notify('File Rejected', 'Only validated files generated from Step 2 are accepted in Step 3.', 'error')
        return
      }
      const revalidated = validateRows(check.rawRows)
      setStep3RawRows(check.rawRows)
      setStep3Rows(revalidated)
      const validCnt = revalidated.filter((r) => r.status === 'valid').length
      if (validCnt === 0) {
        setStep3RejectedReason('Validated report contains 0 valid rows to import. Fix failed rows in Step 2 first.')
      }
    } catch {
      setStep3RejectedReason('Could not parse validation report. Download a fresh validation report in Step 2.')
    }
  }

  const step3ValidRows = (step3Rows || []).filter((r) => r.status === 'valid' && r.parsed !== undefined)
  const step3FailedRows = (step3Rows || []).filter((r) => r.status !== 'valid')

  const handleStartBackgroundImport = () => {
    if (!step3Rows || step3ValidRows.length === 0) return

    const feed = createImportFeed({
      importType,
      uploadedFileName: step3FileName || `${templateFilename}-validation-report.xlsx`,
      totalRecords: step3Rows.length,
      successfulRecords: 0,
      failedRecords: step3FailedRows.length,
      status: 'Pending',
      moduleKey,
      originalRows: step3RawRows,
      successfulRows: step3ValidRows.map(({ parsed: _p, ...snap }) => snap),
      failedRows: step3FailedRows.map(({ parsed: _p, ...snap }) => snap),
    })

    setLastFeedId(feed.id)
    setBgStatus('Processing')
    setBgProgress(10)
    updateImportFeedStatus(feed.id, { status: 'Processing' })
    notify('Import Started', `${feed.id}: Importing ${step3ValidRows.length} valid rows...`, 'info')

    void (async () => {
      try {
        let failedBatch: T[] = []
        const importedCount = await onConfirmImport(
          step3ValidRows.map((r) => r.parsed as T),
          (failed) => {
            failedBatch = failed
          }
        )
        setRetryItems(failedBatch)
        const saveFailedCount = Math.max(0, step3ValidRows.length - importedCount)
        const totalFailed = step3FailedRows.length + saveFailedCount
        const finalStatus = totalFailed > 0 ? 'Completed with Errors' : 'Completed'
        setBgProgress(100)
        setBgStatus(finalStatus)
        updateImportFeedStatus(feed.id, {
          status: finalStatus,
          successfulRecords: importedCount,
          failedRecords: totalFailed,
        })

        if (step3FailedRows.length > 0) {
          recordDownload({
            fileName: `${templateFilename}-import-errors-${feed.id}.xlsx`,
            fileType: 'Import Error Report',
            module: importType,
            recordCount: step3FailedRows.length,
            downloadKind: 'excel-json',
            payload: JSON.stringify({
              rows: step3FailedRows.map((r) => ({
                Row: r.rowNumber,
                Status: r.status.toUpperCase(),
                Reason: r.reason || 'Validation failed',
                ...r.raw,
              })),
              sheetName: 'ImportErrors',
            }),
          })
        }

        notify(
          finalStatus === 'Completed' ? 'Import Completed' : 'Import Completed with Errors',
          `${feed.id}: ${importedCount} of ${step3ValidRows.length} imported${totalFailed > 0 ? `, ${totalFailed} failed/skipped` : ''}.`,
          finalStatus === 'Completed' ? 'success' : 'warning'
        )
      } catch (err) {
        const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message || err)
        setBgProgress(100)
        setBgStatus('Failed')
        updateImportFeedStatus(feed.id, {
          status: 'Failed',
          successfulRecords: 0,
          failedRecords: step3Rows.length,
        })
        notify('Import Failed', `${feed.id}: ${msg}`, 'error')
      }
    })()
  }

  const s2ValidCount = step2Validated ? step2Validated.filter((r) => r.status === 'valid').length : 0
  const s2FailCount = step2Validated ? step2Validated.length - s2ValidCount : 0

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <button type="button" onClick={() => navigate(backPath)} className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
        </button>
        <span>/</span>
        <span>{sectionLabel}</span>
        <span>/</span>
        <span className="font-semibold text-slate-800">{title}</span>
      </div>

      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate('/import-feeds')}>
              <History className="h-4 w-4" /> View Import Feeds
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(backPath)}>
              <ArrowLeft className="h-4 w-4" /> Back to {backLabel}
            </Button>
          </div>
        }
      />

      {/* Standardized 3-Step Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* STEP 1 – Download Template */}
        <Card className="flex flex-col border-slate-200">
          <CardHeader className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between">
              <Badge variant="blue">STEP 1</Badge>
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
            </div>
            <CardTitle className="pt-1 text-base">STEP 1 – Download Template</CardTitle>
            <CardDescription>
              Download the official Excel template with sample data and an Instructions sheet.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-4">
            <div className="space-y-2.5 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="mb-1.5 font-semibold text-slate-800">Required Columns & Formats</div>
                <ul className="space-y-1 text-[11px] text-slate-600">
                  {instructionRows.map((col) => (
                    <li key={col.Column} className="flex items-start justify-between gap-2">
                      <span>
                        <strong className="text-slate-800">{col.Column}</strong>
                        {col.Required === 'Yes' && <span className="ml-0.5 text-red-600">*</span>}
                      </span>
                      <span className="text-right text-slate-500">{col.Format}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-[11px] text-slate-500">
                The downloaded workbook contains two sheets: <strong>Template</strong> (with realistic sample row) and <strong>Instructions</strong>.
              </p>
            </div>
            <Button onClick={handleDownloadTemplate} className="w-full">
              <Download className="h-4 w-4" /> Download Excel Template
            </Button>
          </CardContent>
        </Card>

        {/* STEP 2 – Validate */}
        <Card className="flex flex-col border-slate-200">
          <CardHeader className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between">
              <Badge variant="orange">STEP 2</Badge>
              <ShieldCheck className="h-4 w-4 text-amber-600" />
            </div>
            <CardTitle className="pt-1 text-base">STEP 2 – Validate</CardTitle>
            <CardDescription>
              Upload your filled Excel sheet and validate against ERP masters and business rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-4">
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/30">
                <Upload className="mb-1.5 h-6 w-6 text-slate-400" />
                <span className="text-xs font-medium text-slate-700">
                  {step2File ? step2File.name : 'Choose Excel / CSV file to validate'}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">.xlsx, .xls, or .csv</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleStep2FilePick}
                  className="hidden"
                />
              </label>

              {step2Error && (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{step2Error}</span>
                </div>
              )}

              {step2Validated && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between font-medium">
                    <span className="text-slate-600">Total Rows: {step2Validated.length}</span>
                    <span className="text-emerald-700">Valid: {s2ValidCount}</span>
                    <span className="text-red-600">Failed: {s2FailCount}</span>
                  </div>
                  {renderValidationSummary && renderValidationSummary(step2Validated)}
                  {s2FailCount > 0 && (
                    <div className="max-h-24 space-y-1 overflow-y-auto border-t border-slate-200 pt-1.5 text-[11px] text-red-700">
                      {step2Validated
                        .filter((r) => r.status !== 'valid')
                        .slice(0, 5)
                        .map((r) => (
                          <div key={r.rowNumber}>
                            Row {r.rowNumber}: {r.reason}
                          </div>
                        ))}
                      {s2FailCount > 5 && (
                        <div className="font-medium text-slate-500">
                          + {s2FailCount - 5} more (download Validation Report for full list)
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Button
                variant="outline"
                onClick={handleRunValidation}
                disabled={!step2File || step2RawRows.length === 0}
                className="w-full"
              >
                <FileCheck2 className="h-4 w-4" /> Validate
              </Button>
              <Button
                variant="secondary"
                onClick={handleDownloadValidationReport}
                disabled={!step2Validated}
                className="w-full"
              >
                <Download className="h-4 w-4" /> Download Validation Report
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* STEP 3 – Upload & Import */}
        <Card className="flex flex-col border-slate-200">
          <CardHeader className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between">
              <Badge variant="green">STEP 3</Badge>
              <Upload className="h-4 w-4 text-emerald-600" />
            </div>
            <CardTitle className="pt-1 text-base">STEP 3 – Upload & Import</CardTitle>
            <CardDescription>
              Upload only the validated report downloaded from Step 2 to start background processing.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-4">
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-emerald-400 hover:bg-emerald-50/30">
                <FileCheck2 className="mb-1.5 h-6 w-6 text-slate-400" />
                <span className="text-xs font-medium text-slate-700">
                  {step3FileName || 'Upload Step 2 Validation Report (.xlsx)'}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">Validated files only</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleStep3FilePick}
                  className="hidden"
                />
              </label>

              {step3RejectedReason && (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{step3RejectedReason}</span>
                </div>
              )}

              {step3Rows && !step3RejectedReason && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Validated Report Accepted
                  </div>
                  <div className="mt-1 text-[11px]">
                    Ready to import <strong>{step3ValidRows.length}</strong> valid records
                    {step3FailedRows.length > 0 ? ` (${step3FailedRows.length} failed rows will be logged & skipped)` : ''}.
                  </div>
                </div>
              )}

              {bgStatus !== 'idle' && (
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between font-medium">
                    <span className="flex items-center gap-1.5">
                      {(bgStatus === 'Pending' || bgStatus === 'Processing') && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      )}
                      {lastFeedId} — {bgStatus}
                    </span>
                    <span className="tabular-nums">{bgProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full transition-all duration-300 ${
                        bgStatus === 'Failed'
                          ? 'bg-red-600'
                          : bgStatus === 'Completed with Errors'
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${bgProgress}%` }}
                    />
                  </div>
                  {(bgStatus === 'Completed' || bgStatus === 'Completed with Errors') && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('/import-feeds')}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        Open in Import Feeds →
                      </button>
                      {retryItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const toRetry = [...retryItems]
                            setBgStatus('Processing')
                            setBgProgress(10)
                            void (async () => {
                              let stillFailed: T[] = []
                              const okCount = await onConfirmImport(toRetry, (failed) => {
                                stillFailed = failed
                              })
                              setRetryItems(stillFailed)
                              setBgProgress(100)
                              const nextStatus = stillFailed.length > 0 ? 'Completed with Errors' : 'Completed'
                              setBgStatus(nextStatus)
                              notify(
                                stillFailed.length > 0 ? 'Retry Finished with Errors' : 'All Retried Rows Saved',
                                `${okCount} of ${toRetry.length} failed row(s) saved${stillFailed.length > 0 ? `, ${stillFailed.length} still failed` : ''}.`,
                                stillFailed.length > 0 ? 'warning' : 'success'
                              )
                            })()
                          }}
                          className="rounded-md border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                        >
                          Retry {retryItems.length} Failed Row(s)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Button
              onClick={handleStartBackgroundImport}
              disabled={
                !step3Rows ||
                Boolean(step3RejectedReason) ||
                step3ValidRows.length === 0 ||
                bgStatus === 'Pending' ||
                bgStatus === 'Processing'
              }
              className="w-full"
            >
              {bgStatus === 'Pending' || bgStatus === 'Processing' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing Import...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" /> Import in Background
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Validation Rules Section */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-navy-900" />
            Validation Rules — {importType}
          </CardTitle>
          <CardDescription>
            Every uploaded workbook is verified against these rules before Step 3 background import is enabled.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid grid-cols-1 gap-2 text-xs text-slate-600 md:grid-cols-2">
            {validationRules.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2 rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
