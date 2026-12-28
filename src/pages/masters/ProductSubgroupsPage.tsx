import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Edit3, Plus, Search, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { ProductSubgroup } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'

export function ProductSubgroupsPage() {
  const navigate = useNavigate()
  const { state, can } = useERP()

  const [search, setSearch] = useState('')
  const [groupFilter, setGroupFilter] = useState('ALL')

  const groupMap = useMemo(() => new Map(state.productGroups.map((g) => [g.id, g])), [state.productGroups])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.productSubgroups.filter((s) => {
      if (groupFilter !== 'ALL' && s.productGroupId !== groupFilter) return false
      if (!q) return true
      return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    })
  }, [state.productSubgroups, groupFilter, search])

  const columns: ColumnDef<ProductSubgroup>[] = [
    { key: 'code', header: 'Subgroup Code', render: (s) => <span className="font-mono font-semibold text-navy-900">{s.code}</span> },
    { key: 'name', header: 'Subgroup Name', sortValue: (s) => s.name, render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
    {
      key: 'parent',
      header: 'Parent Product Group',
      render: (s) => <Badge variant="blue">{groupMap.get(s.productGroupId)?.name || s.productGroupId}</Badge>,
    },
    { key: 'desc', header: 'Description', render: (s) => <span className="text-slate-600">{s.description || '-'}</span> },
    { key: 'st', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (s) =>
        can('productSubgroups', 'edit') ? (
          <Button size="sm" variant="ghost" onClick={() => navigate(`/product-subgroups/${s.id}/edit`)}>
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Product Subgroup"
        subtitle="Link product subgroups to parent Product Groups for structured catalog filtering and reporting"
        actions={
          <>
            {can('productSubgroups', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/product-subgroups/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('productSubgroups', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/product-subgroups/new')}>
                <Plus className="h-3.5 w-3.5" /> Add Subgroup
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subgroups..." className="pl-8" />
        </div>
        <Select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="w-56">
          <option value="ALL">All Parent Groups</option>
          {state.productGroups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(s) => s.id} />
    </div>
  )
}
