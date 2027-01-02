import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Plus, Printer, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { DebitNote } from '@/types/erp'
import { BulkStatusBar, type BulkStatusOption } from '@/components/shared/BulkStatusBar'
import { OperationsFilterBar, type DatePresetKey } from '@/components/shared/OperationsFilterBar'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function DebitNotesPage() {
  const navigate = useNavigate()
  const { state, can, bulkUpdateDebitNoteStatus, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [kindFilter, setKindFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<DebitNote | null>(null)

  const vendorMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.debitNotes.filter((d) => {
      if (kindFilter !== 'ALL' && d.noteKind !== kindFilter) return false
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false
      if (fromDate && d.date < fromDate) return false
      if (toDate && d.date > toDate) return false
      if (!q) return true
      const vname = vendorMap.get(d.vendorId)?.name.toLowerCase() || ''
      return (
        d.debitNoteNumber.toLowerCase().includes(q) ||
        vname.includes(q) ||
        (d.purchaseBillNumber?.toLowerCase().includes(q) ?? false) ||
        d.reason.toLowerCase().includes(q)
      )
    })
  }, [state.debitNotes, kindFilter, statusFilter, fromDate, toDate, search, vendorMap])

  const handleDownload = () => {
    const rows = filtered.map((d) => ({
      'Debit Note #': d.debitNoteNumber,
      Date: d.date,
      Vendor: vendorMap.get(d.vendorId)?.name || '',
      Type: d.noteKind,
      'Affects Inventory': d.affectsInventory ? 'Yes (Stock -)' : 'No',
      'Purchase Ref': d.purchaseBillNumber || '-',
      Reason: d.reason,
      Total: d.totalAmount,
      Status: d.status,
    }))
    const fname = `fds-debit-notes-${toISODate()}`
    exportToExcel(rows, fname, 'DebitNotes')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Debit Note',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'DebitNotes' }),
    })
    notify('Exported Debit Notes', `${rows.length} debit notes exported.`)
  }

  const columns: ColumnDef<DebitNote>[] = [
    { key: 'dn', header: 'Debit Note #', sortValue: (d) => d.debitNoteNumber, render: (d) => <span className="font-mono font-semibold text-navy-900">{d.debitNoteNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (d) => d.date, render: (d) => formatDate(d.date) },
    { key: 'ven', header: 'Vendor', render: (d) => vendorMap.get(d.vendorId)?.name || '-' },
    { key: 'kind', header: 'Type', render: (d) => <StatusBadge status={d.noteKind} /> },
    {
      key: 'stk',
      header: 'Inventory Impact',
      render: (d) =>
        d.affectsInventory ? (
          <span className="text-xs font-semibold text-red-600">- Stock Reduced</span>
        ) : (
          <span className="text-xs text-slate-500">Financial Only</span>
        ),
    },
    { key: 'pur', header: 'Purchase Ref', render: (d) => <span className="font-mono">{d.purchaseBillNumber || '-'}</span> },
    { key: 'tot', header: 'Total', align: 'right', render: (d) => <span className="font-semibold">{formatINR(d.totalAmount)}</span> },
    { key: 'st', header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
  ]

  const bulkDebitNoteStatusOptions = useMemo<BulkStatusOption[]>(() => {
    if (!can('debitNotes', 'edit')) return []
    return [
      { value: 'Open', label: 'Open' },
      { value: 'Adjusted', label: 'Adjusted' },
      { value: 'Cancelled', label: 'Cancelled' },
    ]
  }, [can])

  return (
    <>
      {viewing && (
        <div className="hidden print-only p-6">
          <div className="flex justify-between border-b-2 border-navy-900 pb-3">
            <div>
              <h2 className="text-lg font-bold text-navy-900">{state.companySettings.companyName}</h2>
              <p className="text-xs text-slate-600">GSTIN: {state.companySettings.gstin}</p>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold uppercase">Debit Note</div>
              <div className="font-mono text-xs">{viewing.debitNoteNumber}</div>
              <div className="text-xs">{formatDate(viewing.date)}</div>
            </div>
          </div>
          <div className="my-4 text-xs">
            <div><strong>Vendor:</strong> {vendorMap.get(viewing.vendorId)?.name}</div>
            <div><strong>Type:</strong> {viewing.noteKind} ({viewing.affectsInventory ? 'Goods Returned to Vendor' : 'Financial Only'})</div>
            <div><strong>Reason:</strong> {viewing.reason}</div>
          </div>
          <div className="border-t pt-3 text-right text-sm font-bold">
            Total Debit Value: {formatINR(viewing.totalAmount)}
          </div>
        </div>
      )}

      <div className="no-print space-y-4">
        <PageHeader
          title="Debit Notes"
          subtitle="Goods returns to vendors automatically reduce stock; financial-only debit notes adjust payables without changing stock"
          actions={
            <>
              {can('debitNotes', 'import') && (
                <Button variant="outline" size="sm" onClick={() => navigate('/debit-notes/import')}>
                  <Upload className="h-3.5 w-3.5" /> Import Excel
                </Button>
              )}
              {can('debitNotes', 'export') && (
                <Button variant="outline" size="sm" onClick={handleDownload}>
                  <Download className="h-3.5 w-3.5" /> Download Excel
                </Button>
              )}
              {can('debitNotes', 'add') && (
                <Button variant="accent" size="sm" onClick={() => navigate('/debit-notes/new')}>
                  <Plus className="h-3.5 w-3.5" /> Add Debit Note
                </Button>
              )}
            </>
          }
        />

        <OperationsFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search DN #, vendor, purchase ref or reason..."
          groups={[
            {
              label: 'Status',
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: 'Open', label: 'Open' },
                { value: 'Adjusted', label: 'Adjusted' },
                { value: 'Cancelled', label: 'Cancelled' },
              ],
            },
            {
              label: 'Type',
              value: kindFilter,
              onChange: setKindFilter,
              options: [
                { value: 'Goods Return', label: 'Goods Return' },
                { value: 'Financial Adjustment', label: 'Financial Adj.' },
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
            kindFilter !== 'ALL' ||
            statusFilter !== 'ALL' ||
            Boolean(fromDate) ||
            Boolean(toDate)
          }
          onResetAll={() => {
            setSearch('')
            setKindFilter('ALL')
            setStatusFilter('ALL')
            setDatePreset('')
            setFromDate('')
            setToDate('')
          }}
        />

        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(d) => d.id}
          pageSize={50}
          itemLabel="debit note(s)"
          selectable
          selectedKeys={selectedKeys}
          onSelectionChange={setSelectedKeys}
          bulkBar={
            <BulkStatusBar
              selectedCount={selectedKeys.size}
              totalCount={filtered.length}
              itemLabel="debit note(s)"
              statusOptions={bulkDebitNoteStatusOptions}
              onApplyStatus={(status) => {
                bulkUpdateDebitNoteStatus(Array.from(selectedKeys), status as DebitNote['status'])
                setSelectedKeys(new Set())
              }}
              onSelectAllFiltered={() => setSelectedKeys(new Set(filtered.map((d) => d.id)))}
              onClearSelection={() => setSelectedKeys(new Set())}
            />
          }
          onRowClick={(d) => setViewing(d)}
        />
      </div>

      {/* Details Modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewing.debitNoteNumber}</span>
                  <StatusBadge status={viewing.noteKind} />
                </DialogTitle>
                <DialogDescription>
                  {vendorMap.get(viewing.vendorId)?.name} • {formatDate(viewing.date)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="space-y-1 rounded border bg-slate-50 p-3">
                  <div><strong>Stock Impact:</strong> {viewing.affectsInventory ? 'Goods Returned to Vendor (- Stock Reduced)' : 'Financial Adjustment Only (No Stock Change)'}</div>
                  <div><strong>Linked Purchase:</strong> {viewing.purchaseBillNumber || '-'}</div>
                  <div><strong>Reason:</strong> {viewing.reason}</div>
                </div>
                {viewing.items && viewing.items.length > 0 && (
                  <div className="rounded border">
                    <table className="w-full text-xs">
                      <thead className="border-b bg-slate-50">
                        <tr>
                          <th className="p-2 text-left">Returned Product</th>
                          <th className="p-2 text-right">Qty</th>
                          <th className="p-2 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {viewing.items.map((it) => (
                          <tr key={it.id}>
                            <td className="p-2">{it.productName}</td>
                            <td className="p-2 text-right">{it.qty} {it.uom}</td>
                            <td className="p-2 text-right font-semibold">{formatINR(it.totalAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="flex items-center justify-between rounded bg-slate-100 p-3 font-bold">
                  <span>Total Debit Value</span>
                  <span>{formatINR(viewing.totalAmount)}</span>
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="accent" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" /> Print Debit Note
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
