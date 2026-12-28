import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Edit3, Eye, Plus, Search, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getCustomerOutstanding } from '@/lib/erp-engine'
import { formatINR, toISODate } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import type { Customer, CustomerType } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'

const CUSTOMER_TYPES: CustomerType[] = ['Dental Clinic', 'Dentist', 'Hospital', 'Dealer', 'Distributor', 'Retail Customer']

export function CustomersMasterPage() {
  const navigate = useNavigate()
  const { state, can, recordDownload, notify } = useERP()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.customers.filter((c) => {
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      )
    })
  }, [state.customers, typeFilter, search])

  const columns: ColumnDef<Customer>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (c) => c.code,
      render: (c) => <span className="font-mono font-semibold text-navy-900">{c.code}</span>,
    },
    {
      key: 'name',
      header: 'Customer Name',
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <div className="font-medium text-blue-700 hover:underline">{c.name}</div>
          <div className="text-[11px] text-slate-500">
            {c.contactPerson} • {c.phone}
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (c) => <Badge variant="slate">{c.type}</Badge>,
    },
    {
      key: 'gstin',
      header: 'GSTIN',
      render: (c) => <span className="font-mono text-xs">{c.gstin || 'Unregistered'}</span>,
    },
    { key: 'city', header: 'City / State', render: (c) => `${c.city}, ${c.state}` },
    {
      key: 'out',
      header: 'Outstanding',
      align: 'right',
      render: (c) => {
        const stats = getCustomerOutstanding(c, state.salesInvoices, state.creditNotes, state.receipts)
        return <span className="font-semibold text-navy-900 tabular-nums">{formatINR(stats.outstanding)}</span>
      },
    },
    { key: 'st', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => navigate(`/customers/${c.id}`)} title="View Customer Details & Ledger">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {can('customers', 'edit') && (
            <Button size="sm" variant="ghost" onClick={() => navigate(`/customers/${c.id}/edit`)} title="Edit Customer">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        subtitle="Click any customer to open their profile, orders, invoices, and full financial ledger statement"
        actions={
          <>
            {can('customers', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/customers/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('customers', 'export') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const rows = filtered.map((c) => ({
                    Code: c.code,
                    Name: c.name,
                    Type: c.type,
                    GSTIN: c.gstin || 'Unregistered',
                    Contact: c.contactPerson,
                    Phone: c.phone,
                    City: c.city,
                    State: c.state,
                    Status: c.status,
                  }))
                  const fname = `fds-customers-${toISODate()}`
                  exportToExcel(rows, fname, 'Customers')
                  recordDownload({
                    fileName: `${fname}.xlsx`,
                    fileType: 'Excel Export',
                    module: 'Customers',
                    recordCount: rows.length,
                    downloadKind: 'excel-json',
                    payload: JSON.stringify({ rows, sheetName: 'Customers' }),
                  })
                  notify('Exported', 'Customers exported to Excel.')
                }}
              >
                <Download className="h-3.5 w-3.5" /> Export Excel
              </Button>
            )}
            {can('customers', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/customers/new')}>
                <Plus className="h-3.5 w-3.5" /> Add Customer
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, code, GSTIN or city..."
            className="pl-8"
          />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-48">
          <option value="ALL">All Customer Types</option>
          {CUSTOMER_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(c) => c.id}
        onRowClick={(c) => navigate(`/customers/${c.id}`)}
      />
    </div>
  )
}
