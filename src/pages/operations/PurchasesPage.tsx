import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Edit3, Plus, RotateCcw, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { PurchaseInvoice } from '@/types/erp'
import { BulkStatusBar, type BulkStatusOption } from '@/components/shared/BulkStatusBar'
import { OperationsFilterBar, type DatePresetKey } from '@/components/shared/OperationsFilterBar'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select } from '@/components/ui/input'

export function PurchasesPage() {
  const navigate = useNavigate()
  const { state, can, reversePurchaseInvoice, bulkUpdatePurchaseStatus, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [vendorFilter, setVendorFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [datePreset, setDatePreset] = useState<DatePresetKey>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<PurchaseInvoice | null>(null)
  const [confirmReverse, setConfirmReverse] = useState<PurchaseInvoice | null>(null)

  const vendorMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.purchaseInvoices.filter((p) => {
      if (vendorFilter !== 'ALL' && p.supplierId !== vendorFilter) return false
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false
      if (fromDate && p.billDate < fromDate) return false
      if (toDate && p.billDate > toDate) return false
      if (!q) return true
      const vname = vendorMap.get(p.supplierId)?.name.toLowerCase() || ''
      return (
        p.billNumber.toLowerCase().includes(q) ||
        p.supplierInvoiceNumber.toLowerCase().includes(q) ||
        vname.includes(q)
      )
    })
  }, [state.purchaseInvoices, vendorFilter, statusFilter, fromDate, toDate, search, vendorMap])

  const handleDownloadPurchases = () => {
    const rows = filtered.map((p) => ({
      'Purchase #': p.billNumber,
      Date: p.billDate,
      Vendor: vendorMap.get(p.supplierId)?.name || '',
      'Vendor Invoice #': p.supplierInvoiceNumber,
      'Total Units': p.items.reduce((s, it) => s + it.qty, 0),
      Taxable: p.taxableAmount,
      GST: p.cgstTotal + p.sgstTotal + p.igstTotal,
      'Grand Total': p.grandTotal,
      Status: p.status,
    }))
    const fname = `fds-purchases-${toISODate()}`
    exportToExcel(rows, fname, 'Purchases')
    recordDownload({
      fileName: `${fname}.xlsx`,
      fileType: 'Excel Export',
      module: 'Purchases',
      recordCount: rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({ rows, sheetName: 'Purchases' }),
    })
    notify('Purchases Downloaded', `${rows.length} purchase records exported.`)
  }

  const columns: ColumnDef<PurchaseInvoice>[] = [
    { key: 'bill', header: 'Purchase #', sortValue: (p) => p.billNumber, render: (p) => <span className="font-mono font-semibold text-navy-900">{p.billNumber}</span> },
    { key: 'date', header: 'Date', sortValue: (p) => p.billDate, render: (p) => formatDate(p.billDate) },
    { key: 'sinv', header: 'Vendor Invoice #', render: (p) => <span className="font-mono text-xs">{p.supplierInvoiceNumber}</span> },
    { key: 'ven', header: 'Vendor', sortValue: (p) => vendorMap.get(p.supplierId)?.name || '', render: (p) => vendorMap.get(p.supplierId)?.name || '-' },
    {
      key: 'qty',
      header: 'Stock Added',
      align: 'right',
      render: (p) => <span className="font-semibold text-emerald-700">+{p.items.reduce((s, it) => s + it.qty, 0)} Units</span>,
    },
    { key: 'tot', header: 'Grand Total', align: 'right', sortValue: (p) => p.grandTotal, render: (p) => <span className="font-semibold">{formatINR(p.grandTotal)}</span> },
    { key: 'st', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {p.status !== 'Reversed' && can('purchases', 'edit') && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/purchases/${p.id}/edit`)}>
              <Edit3 className="h-3.5 w-3.5" /> Edit
            </Button>
          )}
          {p.status !== 'Reversed' && can('purchases', 'special') && (
            <Button size="sm" variant="ghost" onClick={() => setConfirmReverse(p)} title="Reverse Purchase & Rollback Stock">
              <RotateCcw className="h-3.5 w-3.5 text-red-600" />
            </Button>
          )}
        </div>
      ),
    },
  ]

  const bulkPurchaseStatusOptions = useMemo<BulkStatusOption[]>(() => {
    const opts: BulkStatusOption[] = []
    if (can('purchases', 'edit') || can('purchases', 'special')) {
      opts.push(
        { value: 'Paid', label: 'Paid' },
        { value: 'Partially Paid', label: 'Partially Paid' },
        { value: 'Unpaid', label: 'Unpaid' },
        { value: 'Overdue', label: 'Overdue' }
      )
    }
    if (can('purchases', 'special')) {
      opts.push({ value: 'Reversed', label: 'Reversed' })
    }
    return opts
  }, [can])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchases (Auto Stock Inward)"
        subtitle="Adding a purchase automatically increases available product stock; edits and reversals adjust stock by exact net delta"
        actions={
          <>
            {can('purchases', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/purchases/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('purchases', 'export') && (
              <Button variant="outline" size="sm" onClick={handleDownloadPurchases}>
                <Download className="h-3.5 w-3.5" /> Download Excel
              </Button>
            )}
            {can('purchases', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/purchases/new')}>
                <Plus className="h-3.5 w-3.5" /> Add Single Purchase
              </Button>
            )}
          </>
        }
      />

      <OperationsFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search purchase #, vendor invoice # or vendor..."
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
              { value: 'Reversed', label: 'Reversed' },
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
        advancedActiveCount={vendorFilter !== 'ALL' ? 1 : 0}
        advancedFilters={
          <div className="sm:col-span-6">
            <label className="mb-1 block text-[11px] font-medium text-brand-text-secondary">
              Vendor
            </label>
            <Select
              value={vendorFilter}
              onChange={(e) => setVendorFilter(e.target.value)}
              className="h-8 bg-white text-xs"
            >
              <option value="ALL">All Vendors</option>
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
        }
        hasActiveFilters={
          Boolean(search) ||
          vendorFilter !== 'ALL' ||
          statusFilter !== 'ALL' ||
          Boolean(fromDate) ||
          Boolean(toDate)
        }
        onResetAll={() => {
          setSearch('')
          setVendorFilter('ALL')
          setStatusFilter('ALL')
          setDatePreset('')
          setFromDate('')
          setToDate('')
        }}
      />

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(p) => p.id}
        pageSize={50}
        itemLabel="purchase(s)"
        selectable
        selectedKeys={selectedKeys}
        onSelectionChange={setSelectedKeys}
        bulkBar={
          <BulkStatusBar
            selectedCount={selectedKeys.size}
            totalCount={filtered.length}
            itemLabel="purchase(s)"
            statusOptions={bulkPurchaseStatusOptions}
            onApplyStatus={(status) => {
              bulkUpdatePurchaseStatus(Array.from(selectedKeys), status as PurchaseInvoice['status'])
              setSelectedKeys(new Set())
            }}
            onSelectAllFiltered={() => setSelectedKeys(new Set(filtered.map((p) => p.id)))}
            onClearSelection={() => setSelectedKeys(new Set())}
          />
        }
        onRowClick={(p) => setViewing(p)}
      />

      {/* Purchase Details Modal */}
      <Dialog open={Boolean(viewing)} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewing.billNumber}</span>
                  <StatusBadge status={viewing.status} />
                </DialogTitle>
                <DialogDescription>
                  {vendorMap.get(viewing.supplierId)?.name} • Vendor Ref: {viewing.supplierInvoiceNumber} • {formatDate(viewing.billDate)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="max-h-64 overflow-y-auto rounded border">
                  <table className="w-full text-xs">
                    <thead className="border-b bg-slate-50">
                      <tr>
                        <th className="p-2 text-left">Product</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Purchase Rate</th>
                        <th className="p-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {viewing.items.map((it) => (
                        <tr key={it.id}>
                          <td className="p-2 font-medium">{it.productName}</td>
                          <td className="p-2 text-right">{it.qty} {it.uom}</td>
                          <td className="p-2 text-right">{formatINR(it.rate)}</td>
                          <td className="p-2 text-right font-semibold">{formatINR(it.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-between rounded bg-slate-50 p-3 font-semibold">
                  <span>Grand Total</span>
                  <span className="text-navy-900">{formatINR(viewing.grandTotal)}</span>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reverse Purchase Confirmation */}
      <Dialog open={Boolean(confirmReverse)} onOpenChange={(o) => !o && setConfirmReverse(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Purchase {confirmReverse?.billNumber}?</DialogTitle>
            <DialogDescription>
              This reverses the purchase bill and rolls back the stocked quantities in Inventory & Stock Movement.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmReverse(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (confirmReverse) reversePurchaseInvoice(confirmReverse.id)
                setConfirmReverse(null)
              }}
            >
              Confirm Reversal
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
