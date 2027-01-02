import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Plus, Printer, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { CreditNote } from '@/types/erp'
import { BulkStatusBar, type BulkStatusOption } from '@/components/shared/BulkStatusBar'
import { OperationsFilterBar, type DatePresetKey } from '@/components/shared/OperationsFilterBar'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function CreditNotesPage() {
  const navigate = useNavigate()
  const { state, can, bulkUpdateCreditNoteStatus, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [kindFilter, setKindFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<CreditNote | null>(null)

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.creditNotes.filter((c) => {
      if (kindFilter !== 'ALL' && c.noteKind !== kindFilter) return false
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false
      if (fromDate && c.date < fromDate) return false
      if (toDate && c.date > toDate) return false
      if (!q) return true
      const cname = customerMap.get(c.customerId)?.name.toLowerCase() || ''
      return (
        c.creditNoteNumber.toLowerCase().includes(q) ||
        cname.includes(q) ||
        (c.invoiceNumber?.toLowerCase().includes(q) ?? false) ||
        c.reason.toLowerCase().includes(q)
      )
    })
  }, [state.creditNotes, kindFilter, statusFilter, fromDate, toDate, search, customerMap])

  const handleDownload = () => {
    const rows = filtered.map((c) => ({
      'Credit Note #': c.creditNoteNumber,
      Date: c.date,
      Customer: customerMap.get(c.customerId)?.name || '',
      Type: c.noteKind,
      'Affects Inventory': c.affectsInventory ? 'Yes (Stock +)' : 'No',
      'Invoice Ref': c.invoiceNumber || '-',
      Reason: c.reason,
      Total: c.totalAmount,
      Status: c.status,
    }))
    const fname = `fds-credit-notes-${toISODate()}`
    exportToExcel(rows, fname, 'CreditNotes')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Credit Note',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'CreditNotes' }),
    })
    notify('Exported Credit Notes', `${rows.length} credit notes exported.`)
  }

  const columns: ColumnDef<CreditNote>[] = [
    { key: 'cn', header: 'Credit Note #', sortValue: (c) => c.creditNoteNumber, render: (c) => <span className="font-mono font-semibold text-navy-900">{c.creditNoteNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (c) => c.date, render: (c) => formatDate(c.date) },
    { key: 'cust', header: 'Customer', render: (c) => customerMap.get(c.customerId)?.name || '-' },
    { key: 'kind', header: 'Type', render: (c) => <StatusBadge status={c.noteKind} /> },
    {
      key: 'stk',
      header: 'Inventory Impact',
      render: (c) =>
        c.affectsInventory ? (
          <span className="text-xs font-semibold text-emerald-700">+ Stock Restored</span>
        ) : (
          <span className="text-xs text-slate-500">Financial Only</span>
        ),
    },
    { key: 'inv', header: 'Invoice Ref', render: (c) => <span className="font-mono">{c.invoiceNumber || '-'}</span> },
    { key: 'tot', header: 'Total', align: 'right', render: (c) => <span className="font-semibold">{formatINR(c.totalAmount)}</span> },
    { key: 'st', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
  ]

  const bulkCreditNoteStatusOptions = useMemo<BulkStatusOption[]>(() => {
    if (!can('creditNotes', 'edit')) return []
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
              <div className="text-sm font-bold uppercase">Credit Note</div>
              <div className="font-mono text-xs">{viewing.creditNoteNumber}</div>
              <div className="text-xs">{formatDate(viewing.date)}</div>
            </div>
          </div>
          <div className="my-4 text-xs">
            <div><strong>Customer:</strong> {customerMap.get(viewing.customerId)?.name}</div>
            <div><strong>Type:</strong> {viewing.noteKind} ({viewing.affectsInventory ? 'Goods Returned to Stock' : 'Financial Only'})</div>
            <div><strong>Reason:</strong> {viewing.reason}</div>
          </div>
          <div className="border-t pt-3 text-right text-sm font-bold">
            Total Credit Value: {formatINR(viewing.totalAmount)}
          </div>
        </div>
      )}

      <div className="no-print space-y-4">
        <PageHeader
          title="Credit Notes"
          subtitle="Accepted goods returns automatically increase stock; financial-only credit notes adjust customer balances without changing stock"
          actions={
            <>
              {can('creditNotes', 'import') && (
                <Button variant="outline" size="sm" onClick={() => navigate('/credit-notes/import')}>
                  <Upload className="h-3.5 w-3.5" /> Import Excel
                </Button>
              )}
              {can('creditNotes', 'export') && (
                <Button variant="outline" size="sm" onClick={handleDownload}>
                  <Download className="h-3.5 w-3.5" /> Download Excel
                </Button>
              )}
              {can('creditNotes', 'add') && (
                <Button variant="accent" size="sm" onClick={() => navigate('/credit-notes/new')}>
                  <Plus className="h-3.5 w-3.5" /> Add Credit Note
                </Button>
              )}
            </>
          }
        />

        <OperationsFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search CN #, customer, invoice ref or reason..."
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
          keyExtractor={(c) => c.id}
          pageSize={50}
          itemLabel="credit note(s)"
          selectable
          selectedKeys={selectedKeys}
          onSelectionChange={setSelectedKeys}
          bulkBar={
            <BulkStatusBar
              selectedCount={selectedKeys.size}
              totalCount={filtered.length}
              itemLabel="credit note(s)"
              statusOptions={bulkCreditNoteStatusOptions}
              onApplyStatus={(status) => {
                bulkUpdateCreditNoteStatus(Array.from(selectedKeys), status as CreditNote['status'])
                setSelectedKeys(new Set())
              }}
              onSelectAllFiltered={() => setSelectedKeys(new Set(filtered.map((c) => c.id)))}
              onClearSelection={() => setSelectedKeys(new Set())}
            />
          }
          onRowClick={(c) => setViewing(c)}
        />
      </div>

      {/* Details Modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-lg">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewing.creditNoteNumber}</span>
                  <StatusBadge status={viewing.noteKind} />
                </DialogTitle>
                <DialogDescription>
                  {customerMap.get(viewing.customerId)?.name} • {formatDate(viewing.date)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="space-y-1 rounded border bg-slate-50 p-3">
                  <div><strong>Stock Impact:</strong> {viewing.affectsInventory ? 'Accepted Goods Return (+ Stock Increased)' : 'Financial Adjustment Only (No Stock Change)'}</div>
                  <div><strong>Linked Invoice:</strong> {viewing.invoiceNumber || '-'}</div>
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
                  <span>Total Credit Value</span>
                  <span>{formatINR(viewing.totalAmount)}</span>
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="accent" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" /> Print Credit Note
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
