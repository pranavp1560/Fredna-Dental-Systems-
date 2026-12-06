import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Edit3, Plus, Search, ShieldCheck, UserCheck, UserPlus, Users } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { AppUser } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'

export function UsersRolesPage() {
  const { state, addUser, updateUser, notify } = useERP()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AppUser | null>(null)

  const [form, setForm] = useState<Omit<AppUser, 'id'>>({
    name: '',
    email: '',
    phone: '',
    role: state.roles[0]?.name || 'Sales Executive',
    department: 'Maharashtra B2B Sales',
    status: 'Active',
    permissions: [],
    lastActive: 'Just now',
  })

  const roleMap = useMemo(() => new Map(state.roles.map((r) => [r.name, r])), [state.roles])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false
      if (!q) return true
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      )
    })
  }, [state.users, search, roleFilter, statusFilter])

  const activeCount = useMemo(() => state.users.filter((u) => u.status === 'Active').length, [state.users])
  const deptCount = useMemo(() => new Set(state.users.map((u) => u.department)).size, [state.users])

  const openAdd = () => {
    setEditing(null)
    setForm({
      name: '',
      email: '',
      phone: '+91 ',
      role: state.roles[2]?.name || state.roles[0]?.name || 'Sales Executive',
      department: 'Maharashtra B2B Sales',
      status: 'Active',
      permissions: [],
      lastActive: 'Pending First Login',
    })
    setModalOpen(true)
  }

  const openEdit = (u: AppUser) => {
    setEditing(u)
    const { id: _id, ...rest } = u
    setForm(rest)
    setModalOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.email.trim()) {
      notify('Missing Details', 'User name and email address are required.', 'error')
      return
    }
    const roleObj = roleMap.get(form.role)
    const derivedPerms = roleObj
      ? roleObj.permissions.filter((p) => p.view).map((p) => p.module)
      : form.permissions

    if (editing) {
      updateUser({ ...form, id: editing.id, permissions: derivedPerms })
    } else {
      addUser({ ...form, permissions: derivedPerms })
    }
    setModalOpen(false)
  }

  const toggleStatus = (u: AppUser) => {
    updateUser({ ...u, status: u.status === 'Active' ? 'Inactive' : 'Active' })
  }

  const columns: ColumnDef<AppUser>[] = [
    {
      key: 'user',
      header: 'User',
      sortValue: (u) => u.name,
      render: (u) => {
        const initials = u.name
          .split(' ')
          .map((n) => n[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
        return (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-[11px] font-bold text-white">
              {initials}
            </div>
            <div>
              <div className="font-semibold text-slate-900">{u.name}</div>
              <div className="text-[11px] text-slate-500">
                {u.email}
                {u.phone ? ` • ${u.phone}` : ''}
              </div>
            </div>
          </div>
        )
      },
    },
    {
      key: 'role',
      header: 'Assigned Role',
      sortValue: (u) => u.role,
      render: (u) => {
        const roleDef = roleMap.get(u.role)
        const variant =
          roleDef?.color === 'emerald'
            ? 'green'
            : roleDef?.color === 'purple'
              ? 'purple'
              : roleDef?.color === 'orange'
                ? 'orange'
                : 'blue'
        return <Badge variant={variant}>{u.role}</Badge>
      },
    },
    {
      key: 'dept',
      header: 'Department',
      sortValue: (u) => u.department,
      render: (u) => <span className="text-slate-700">{u.department}</span>,
    },
    {
      key: 'access',
      header: 'Module Access',
      render: (u) => {
        const roleDef = roleMap.get(u.role)
        const viewCount = roleDef
          ? roleDef.permissions.filter((p) => p.view).length
          : u.permissions.length
        return (
          <span className="text-xs text-slate-600">
            {viewCount} {roleDef ? `/ ${roleDef.permissions.length} modules` : 'permissions'}
          </span>
        )
      },
    },
    {
      key: 'active',
      header: 'Last Activity',
      render: (u) => <span className="text-[11px] text-slate-500">{u.lastActive || 'Active Session'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => openEdit(u)}>
            <Edit3 className="h-3.5 w-3.5" /> Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => toggleStatus(u)}>
            {u.status === 'Active' ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="User Roles & Team Access"
        subtitle="Manage Fredna Dental Systems ERP users, assign operational roles, and control active access"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/admin/roles')}>
              <ShieldCheck className="h-3.5 w-3.5" /> Configure Role Matrix
            </Button>
            <Button variant="accent" size="sm" onClick={openAdd}>
              <UserPlus className="h-3.5 w-3.5" /> Add User
            </Button>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Total Users</div>
              <div className="mt-1 text-2xl font-bold text-navy-900">{state.users.length}</div>
            </div>
            <Users className="h-7 w-7 text-blue-600/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Active Accounts</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">{activeCount}</div>
            </div>
            <UserCheck className="h-7 w-7 text-emerald-600/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Defined Roles</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{state.roles.length}</div>
            </div>
            <ShieldCheck className="h-7 w-7 text-indigo-600/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Departments</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{deptCount}</div>
            </div>
            <Plus className="h-7 w-7 text-slate-400" />
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user name, email, role or department..."
            className="pl-8"
          />
        </div>
        <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-48">
          <option value="ALL">All Roles</option>
          {state.roles.map((r) => (
            <option key={r.id} value={r.name}>
              {r.name}
            </option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="ALL">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(u) => u.id}
        onRowClick={(u) => openEdit(u)}
      />

      {/* Add / Edit User Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit User — ${editing.name}` : 'Add ERP User'}</DialogTitle>
            <DialogDescription>
              Assign an access role and department. Module permissions inherit from Role Management.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="sm:col-span-2">
              <label className="font-medium text-slate-700">Full Name *</label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Ananya Nair"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Work Email *</label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@frednadental.demo"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Phone</label>
              <Input
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98200 00000"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Assigned Role</label>
              <Select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {state.roles.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="font-medium text-slate-700">Department</label>
              <Input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Finance & GST / B2B Sales"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-medium text-slate-700">Account Status</label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AppUser['status'] })}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 border-t pt-3 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                {editing ? 'Save User Changes' : 'Create User'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
