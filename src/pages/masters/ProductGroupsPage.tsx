import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Edit3, Plus, Search, Upload } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { ProductGroup } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ProductGroupsPage() {
  const navigate = useNavigate()
  const { state, can } = useERP()
  const [search, setSearch] = useState('')

  const productCountByGroup = useMemo(() => {
    const map = new Map<string, number>()
    state.products.forEach((p) => {
      if (p.productGroupId) map.set(p.productGroupId, (map.get(p.productGroupId) || 0) + 1)
    })
    return map
  }, [state.products])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.productGroups.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q)
    )
  }, [state.productGroups, search])

  const columns: ColumnDef<ProductGroup>[] = [
    { key: 'code', header: 'Group Code', render: (g) => <span className="font-mono font-semibold text-navy-900">{g.code}</span> },
    { key: 'name', header: 'Product Group Name', sortValue: (g) => g.name, render: (g) => <span className="font-medium text-slate-900">{g.name}</span> },
    { key: 'desc', header: 'Description', render: (g) => <span className="text-slate-600">{g.description || '-'}</span> },
    { key: 'cnt', header: 'Products', align: 'center', render: (g) => `${productCountByGroup.get(g.id) || 0} SKUs` },
    { key: 'st', header: 'Status', render: (g) => <StatusBadge status={g.status} /> },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (g) =>
        can('productGroups', 'edit') ? (
          <Button size="sm" variant="ghost" onClick={() => navigate(`/product-groups/${g.id}/edit`)}>
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Product Group"
        subtitle="Organize dental products into top-level product groups"
        actions={
          <>
            {can('productGroups', 'import') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/product-groups/import')}>
                <Upload className="h-3.5 w-3.5" /> Import Excel
              </Button>
            )}
            {can('productGroups', 'add') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/product-groups/new')}>
                <Plus className="h-3.5 w-3.5" /> Add Group
              </Button>
            )}
          </>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product groups..." className="pl-8" />
        </div>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(g) => g.id} />
    </div>
  )
}
