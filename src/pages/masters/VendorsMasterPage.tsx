import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Edit3, Plus, Search, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getSupplierOutstanding } from '@/lib/erp-engine'
import { formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { Supplier } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'

export function VendorsMasterPage() {
  const navigate = useNavigate()
  const { state, can, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.suppliers.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false
      if (!q) return true
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.gstin.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q)
      )
    })
  }, [state.suppliers, statusFilter, search])

  const columns: ColumnDef<Supplier>[] = [
    { key: 'code', header: 'Code', sortValue: (s) => s.code, render: (s) => <span className="font-mono font-semibold text-navy-900">{s.code}</span> },
    {
      key: 'name',
      header: 'Vendor Name',
      sortValue: (s) => s.name,
      render: (s) => (
        <div>
          <div className="font-medium text-slate-900">{s.name}</div>
          <div className="text-[11px] text-slate-500">
            {s.contactPerson} • {s.phone}
          </div>
        </div>
      ),
    },
    { key: 'gstin', header: 'GSTIN', render: (s) => <span className="font-mono text-xs">{s.gstin || '—'}</span> },
    { key: 'city', header: 'City / State', render: (s) => `${s.city}, ${s.state}` },
    { key: 'focus', header: 'Category Focus', render: (s) => s.categoryFocus },
    {
      key: 'pay',
      header: 'Payable Bal',
      align: 'right',
      render: (s) => (
        <span className="font-semibold tabular-nums">
          {formatINR(getSupplierOutstanding(s, state.purchaseInvoices, state.supplierPayments))}
        </span>
      ),
    },
    { key: 'st', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (s) =>
        can('vendors', 'edit') ? (
          <Button size="sm" variant="ghost" onClick={() => navigate(`/vendors/${s.id}/edit`)}>
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Vendors Master"
        subtitle="Manage implant, abutment, bone graft, and surgical kit suppliers for Purchases & Debit Notes"
        actions={
          <>
            {can('vendors', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/vendors/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('vendors', 'export') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const rows = filtered.map((s) => ({
                    Code: s.code,
                    Name: s.name,
                    GSTIN: s.gstin,
                    Contact: s.contactPerson,
                    Phone: s.phone,
                    City: s.city,
                    State: s.state,
                    Status: s.status,
                  }))
                  const fname = `fds-vendors-${toISODate()}`
                  exportToExcel(rows, fname, 'Vendors')
                  recordDownload({
                    fileName: `${fname}.xlsx`,
                    fileType: 'Excel Export',
                    module: 'Vendors',
                    recordCount: rows.length,
                    downloadKind: 'excel-json',
                    payload: JSON.stringify({ rows, sheetName: 'Vendors' }),
                  })
                  notify('Exported', 'Vendors exported to Excel.')
                }}
              >
                <Download className="h-3.5 w-3.5" /> Export Excel
              </Button>
            )}
            {can('vendors', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/vendors/new')}>
                <Plus className="h-3.5 w-3.5" /> Add Vendor
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search vendor name, code, GSTIN or city..." className="pl-8" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="ALL">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(s) => s.id} />
    </div>
  )
}
