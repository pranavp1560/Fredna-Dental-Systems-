import React, { useMemo, useState } from 'react'
import { Edit3, Plus, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getSupplierOutstanding } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Supplier } from '@/types/erp'

export function SuppliersPage() {
  const { state, addSupplier, updateSupplier } = useERP()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState<Omit<Supplier, 'id'>>({
    code: '',
    name: '',
    gstin: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 0,
    categoryFocus: 'Dental Crowns & Implants',
    status: 'Active',
  })

  const openAdd = () => {
    setEditing(null)
    setForm({
      code: `S-${2001 + state.suppliers.length}`,
      name: '',
      gstin: '27AAACX0000A1Z5',
      contactPerson: '',
      phone: '+91 22 4000 0000',
      email: '',
      address: '',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      paymentTerms: 'Net 30 Days',
      openingBalance: 0,
      categoryFocus: 'Dental Consumables',
      status: 'Active',
    })
    setOpen(true)
  }

  const openEdit = (s: Supplier) => {
    setEditing(s)
    const { id: _id, ...rest } = s
    setForm(rest)
    setOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (editing) updateSupplier({ ...form, id: editing.id })
    else addSupplier(form)
    setOpen(false)
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.suppliers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.categoryFocus.toLowerCase().includes(q)
    )
  }, [state.suppliers, search])

  const columns: ColumnDef<Supplier>[] = [
    { key: 'code', header: 'Code', render: (s) => <span className="font-mono font-semibold">{s.code}</span> },
    {
      key: 'name',
      header: 'Supplier Name & GSTIN',
      sortValue: (s) => s.name,
      render: (s) => (
        <div>
          <div className="font-medium text-slate-900">{s.name}</div>
          <div className="text-[11px] text-slate-500">GSTIN: {s.gstin} • {s.city}, {s.state}</div>
        </div>
      ),
    },
    { key: 'focus', header: 'Category Focus', render: (s) => s.categoryFocus },
    { key: 'contact', header: 'Contact', render: (s) => `${s.contactPerson} (${s.phone})` },
    {
      key: 'out',
      header: 'Payable Bal',
      align: 'right',
      render: (s) => (
        <span className="font-semibold text-navy-900">
          {formatINR(getSupplierOutstanding(s, state.purchaseInvoices, state.supplierPayments))}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (s) => (
        <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
          <Edit3 className="h-3.5 w-3.5" />
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dental Suppliers"
        subtitle="Manage manufacturers, CAD/CAM labs, and dental importers"
        actions={
          <Button variant="accent" size="sm" onClick={openAdd}>
            <Plus className="h-3.5 w-3.5" /> Add Supplier
          </Button>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search suppliers..." className="pl-8" />
        </div>
      </div>

      <DataTable data={filtered} columns={columns} keyExtractor={(s) => s.id} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add Dental Supplier'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium">Supplier Code *</label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-medium">Supplier Name *</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-medium">GSTIN</label>
              <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium">Contact Person</label>
              <Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium">Phone</label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium">Email</label>
              <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium">Address</label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium">City</label>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium">State & Code</label>
              <div className="flex gap-2">
                <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                <Input className="w-20" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Save Supplier</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
