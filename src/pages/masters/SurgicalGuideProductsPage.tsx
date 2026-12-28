import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Edit3, Plus, Search, Stethoscope, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatINR } from '@/lib/formatters'
import type { SurgicalGuideProduct } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'

export function SurgicalGuideProductsPage() {
  const { state, can } = useERP()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.surgicalGuideProducts.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.hsnCode.toLowerCase().includes(q)
      )
    })
  }, [state.surgicalGuideProducts, statusFilter, search])

  const columns: ColumnDef<SurgicalGuideProduct>[] = [
    {
      key: 'code',
      header: 'Product Code',
      sortValue: (p) => p.code,
      render: (p) => <span className="font-mono font-semibold text-navy-900">{p.code}</span>,
    },
    {
      key: 'name',
      header: 'Product Name / Description',
      sortValue: (p) => p.name,
      render: (p) => (
        <div>
          <div className="font-medium text-slate-900">{p.name}</div>
          {p.description && <div className="text-[11px] text-slate-500">{p.description}</div>}
        </div>
      ),
    },
    {
      key: 'hsn',
      header: 'HSN Code',
      sortValue: (p) => p.hsnCode,
      render: (p) => <span className="font-mono text-xs text-slate-700">{p.hsnCode}</span>,
    },
    {
      key: 'gst',
      header: 'GST %',
      align: 'center',
      render: (p) => <Badge variant="slate">{p.gstRate}%</Badge>,
    },
    {
      key: 'amount',
      header: 'Default Amount',
      align: 'right',
      sortValue: (p) => p.defaultAmount,
      render: (p) => <span className="font-semibold tabular-nums">{formatINR(p.defaultAmount)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (p) => p.status,
      render: (p) => <StatusBadge status={p.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) =>
        can('surgicalGuideProducts', 'edit') ? (
          <Button size="sm" variant="ghost" onClick={() => navigate(`/surgical-guide-products/${p.id}/edit`)}>
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Surgical Guide Products"
        subtitle="Master catalog of Surgical Guide procedures, descriptions, HSN codes, and default clinical pricing."
        actions={
          <div className="flex flex-wrap gap-2">
            {can('surgicalGuideProducts', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/surgical-guide-products/import')}>
                <Upload className="h-4 w-4" /> Import Excel
              </Button>
            )}
            {can('surgicalGuideProducts', 'add') && (
              <Button size="sm" onClick={() => navigate('/surgical-guide-products/new')}>
                <Plus className="h-4 w-4" /> Add New Product
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Total Guide Products</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{state.surgicalGuideProducts.length}</div>
            </div>
            <div className="rounded-lg bg-navy-900/10 p-2.5 text-navy-900">
              <Stethoscope className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Active Catalog Items</div>
            <div className="text-2xl font-bold text-emerald-700 tabular-nums">
              {state.surgicalGuideProducts.filter((p) => p.status === 'Active').length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Inactive Items</div>
            <div className="text-2xl font-bold text-slate-500 tabular-nums">
              {state.surgicalGuideProducts.filter((p) => p.status === 'Inactive').length}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by product code, description, or HSN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="ALL">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(p) => p.id}
        emptyMessage="No surgical guide products found."
      />
    </div>
  )
}
