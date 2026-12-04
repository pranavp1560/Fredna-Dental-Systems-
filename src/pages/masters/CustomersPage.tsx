import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Edit3, Eye, Plus, Search } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { getCustomerOutstanding } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Customer, CustomerType } from '@/types/erp'

const CUSTOMER_TYPES: CustomerType[] = [
  'Dental Clinic',
  'Dentist',
  'Hospital',
  'Dealer',
  'Distributor',
  'Retail Customer',
]

export function CustomersPage() {
  const { state, addCustomer, updateCustomer } = useERP()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)

  const [form, setForm] = useState<Omit<Customer, 'id'>>({
    code: '',
    name: '',
    type: 'Dental Clinic',
    gstin: '',
    contactPerson: '',
    phone: '',
    email: '',
    billingAddress: '',
    shippingAddress: '',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 500000,
    creditDays: 30,
    openingBalance: 0,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  })

  const openAdd = () => {
    setEditing(null)
    setForm({
      code: `C-${1001 + state.customers.length}`,
      name: '',
      type: 'Dental Clinic',
      gstin: '27AABCX0000A1Z5',
      contactPerson: '',
      phone: '+91 98200 00000',
      email: '',
      billingAddress: '',
      shippingAddress: '',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      creditLimit: 500000,
      creditDays: 30,
      openingBalance: 0,
      salesperson: 'Rohan Deshpande',
      status: 'Active',
    })
    setOpen(true)
  }

  const openEdit = (c: Customer) => {
    setEditing(c)
    const { id: _id, ...rest } = c
    setForm(rest)
    setOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (editing) updateCustomer({ ...form, id: editing.id })
    else addCustomer(form)
    setOpen(false)
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.customers.filter((c) => {
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q)
      )
    })
  }, [state.customers, search, typeFilter])

  const columns: ColumnDef<Customer>[] = [
    { key: 'code', header: 'Code', sortValue: (c) => c.code, render: (c) => <span className="font-mono font-semibold text-navy-900">{c.code}</span> },
    {
      key: 'name',
      header: 'Customer & City',
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <div className="font-medium text-slate-900">{c.name}</div>
          <div className="text-[11px] text-slate-500">
            {c.contactPerson} • {c.city}, {c.state}
          </div>
        </div>
      ),
    },
    { key: 'type', header: 'Segment', render: (c) => <Badge variant="blue">{c.type}</Badge> },
    { key: 'gstin', header: 'GSTIN', render: (c) => <span className="font-mono text-[11px]">{c.gstin || 'Unregistered'}</span> },
    { key: 'limit', header: 'Credit Limit', align: 'right', render: (c) => formatINR(c.creditLimit) },
    {
      key: 'out',
      header: 'Outstanding',
      align: 'right',
      render: (c) => {
        const out = getCustomerOutstanding(c, state.salesInvoices, state.creditNotes, state.receipts).outstanding
        return <span className={`font-semibold ${out > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatINR(out)}</span>
      },
    },
    { key: 'st', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => navigate(`/masters/customers/${c.id}`)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customer Master"
        subtitle={`${state.customers.length} Dental Clinics, Hospitals, Dealers, Distributors & Dentists`}
        actions={
          <Button variant="accent" size="sm" onClick={openAdd}>
            <Plus className="h-3.5 w-3.5" /> Add Customer
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3 rounded-lg border bg-white p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, code, city or GSTIN..." className="pl-8" />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-48">
          <option value="ALL">All Customer Types</option>
          {CUSTOMER_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(c) => c.id}
        onRowClick={(c) => navigate(`/masters/customers/${c.id}`)}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add New Customer'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium">Customer Code *</label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-medium">Customer Name *</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-medium">Customer Type</label>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CustomerType })}>
                {CUSTOMER_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium">GSTIN (Placeholder)</label>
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
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-medium">State</label>
                <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-medium">State Code</label>
                <Input value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium">Billing Address</label>
              <Input
                value={form.billingAddress}
                onChange={(e) => setForm({ ...form, billingAddress: e.target.value, shippingAddress: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <div>
                <label className="text-xs font-medium">Credit Limit (₹)</label>
                <Input type="number" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-xs font-medium">Credit Days</label>
                <Input type="number" value={form.creditDays} onChange={(e) => setForm({ ...form, creditDays: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-xs font-medium">Opening Balance</label>
                <Input type="number" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="accent">Save Customer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
