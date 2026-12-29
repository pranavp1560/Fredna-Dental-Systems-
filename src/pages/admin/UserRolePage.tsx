import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react'
import {
  FIELD_LIMITS,
  validateEmail,
  validatePassword,
  validatePhone,
  validateTextField,
} from '@/lib/security'
import { useERP } from '@/store/ERPContext'
import type { AppUser, PortalAccess } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function UserRolePage() {
  const {
    state,
    activeUser,
    isMainAdmin,
    can,
    addUser,
    updateUser,
    resetUserPassword,
    notify,
  } = useERP()
  const navigate = useNavigate()

  const [tab, setTab] = useState<'all' | 'salesmen'>('all')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AppUser | null>(null)
  const [viewingUser, setViewingUser] = useState<AppUser | null>(null)
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null)
  const [custSearch, setCustSearch] = useState('')

  const [form, setForm] = useState<Omit<AppUser, 'id'>>({
    employeeId: '',
    username: '',
    password: '',
    portalAccess: 'erp',
    assignedCustomerIds: [],
    canEditOwnDraftOrders: true,
    canDeleteOwnDraftOrders: false,
    canViewOutstanding: true,
    canApplyDiscount: false,
    name: '',
    email: '',
    phone: '+91 ',
    role: state.roles.find((r) => !r.isMainAdmin)?.name || state.roles[0]?.name || 'Sales Executive',
    department: 'Sales Operations',
    status: 'Active',
    permissions: [],
    lastActive: 'Just now',
  })

  const roleMap = useMemo(() => new Map(state.roles.map((r) => [r.name, r])), [state.roles])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.users.filter((u) => {
      if (tab === 'salesmen') {
        const isSm = u.portalAccess === 'salesman' || u.portalAccess === 'both' || u.role === 'Sales Executive'
        if (!isSm) return false
      }
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false
      if (!q) return true
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.employeeId?.toLowerCase().includes(q) ?? false) ||
        (u.username?.toLowerCase().includes(q) ?? false) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      )
    })
  }, [state.users, tab, search, roleFilter, statusFilter])

  const activeCount = useMemo(() => state.users.filter((u) => u.status === 'Active').length, [state.users])
  const salesmanCount = useMemo(
    () => state.users.filter((u) => u.portalAccess === 'salesman' || u.portalAccess === 'both' || u.role === 'Sales Executive').length,
    [state.users]
  )
  const mainAdminCount = useMemo(
    () => state.users.filter((u) => roleMap.get(u.role)?.isMainAdmin).length,
    [state.users, roleMap]
  )

  const openAdd = (presetSalesman = false) => {
    if (!isMainAdmin) {
      notify('Restricted Action', 'Only the Main Admin can add new users or Salesman accounts.', 'error')
      return
    }
    setEditing(null)
    setCustSearch('')
    setForm({
      employeeId: presetSalesman ? `EMP-S0${state.users.length + 1}` : `EMP-00${state.users.length + 1}`,
      username: '',
      password: '',
      portalAccess: presetSalesman ? 'salesman' : 'erp',
      assignedCustomerIds: [],
      canEditOwnDraftOrders: true,
      canDeleteOwnDraftOrders: false,
      canViewOutstanding: true,
      canApplyDiscount: false,
      name: '',
      email: '',
      phone: '+91 ',
      role: presetSalesman
        ? 'Sales Executive'
        : state.roles.find((r) => !r.isMainAdmin)?.name || state.roles[0]?.name || 'Sales Executive',
      department: presetSalesman ? 'Field Sales' : 'Operations',
      status: 'Active',
      permissions: [],
      lastActive: 'Just now',
    })
    setModalOpen(true)
  }

  const openEdit = (user: AppUser) => {
    if (!isMainAdmin && !can('userRoles', 'edit')) {
      notify('Permission Denied', 'You do not have permission to edit user roles.', 'error')
      return
    }
    setEditing(user)
    setCustSearch('')
    setForm({
      employeeId: user.employeeId || '',
      username: user.username || '',
      password: '',
      portalAccess: user.portalAccess || (user.role === 'Sales Executive' ? 'salesman' : 'erp'),
      assignedCustomerIds: user.assignedCustomerIds || [],
      canEditOwnDraftOrders: user.canEditOwnDraftOrders ?? true,
      canDeleteOwnDraftOrders: user.canDeleteOwnDraftOrders ?? false,
      canViewOutstanding: user.canViewOutstanding ?? true,
      canApplyDiscount: user.canApplyDiscount ?? false,
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      department: user.department,
      status: user.status,
      permissions: user.permissions,
      lastActive: user.lastActive,
    })
    setModalOpen(true)
  }

  const saveUser = (e: React.FormEvent) => {
    e.preventDefault()
    const nameCheck = validateTextField(form.name, 'Full name', { required: true, maxLength: FIELD_LIMITS.name })
    if (!nameCheck.ok) {
      notify('Invalid Input', nameCheck.error || 'Invalid name.', 'warning')
      return
    }
    const emailCheck = validateEmail(form.email, true)
    if (!emailCheck.ok) {
      notify('Invalid Input', emailCheck.error || 'Invalid email address.', 'warning')
      return
    }
    if (form.username) {
      const userCheck = validateTextField(form.username, 'Username', { maxLength: FIELD_LIMITS.username })
      if (!userCheck.ok) {
        notify('Invalid Input', userCheck.error || 'Invalid username.', 'warning')
        return
      }
    }
    if (form.phone) {
      const phoneCheck = validatePhone(form.phone, false)
      if (!phoneCheck.ok) {
        notify('Invalid Input', phoneCheck.error || 'Invalid phone number.', 'warning')
        return
      }
    }
    if (form.department) {
      const deptCheck = validateTextField(form.department, 'Department', { maxLength: FIELD_LIMITS.department })
      if (!deptCheck.ok) {
        notify('Invalid Input', deptCheck.error || 'Invalid department.', 'warning')
        return
      }
    }
    if (form.employeeId) {
      const empCheck = validateTextField(form.employeeId, 'Employee ID', { maxLength: FIELD_LIMITS.sku })
      if (!empCheck.ok) {
        notify('Invalid Input', empCheck.error || 'Invalid employee ID.', 'warning')
        return
      }
    }
    if (!editing && form.password) {
      const passCheck = validatePassword(form.password)
      if (!passCheck.ok) {
        notify('Invalid Input', passCheck.error || 'Invalid password.', 'warning')
        return
      }
    }
    const normalizedForm = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      username: form.username?.trim() || form.email.trim().toLowerCase().split('@')[0],
      employeeId: form.employeeId?.trim() || undefined,
    }
    if (editing) {
      if (editing.id === activeUser.id && form.status !== 'Active') {
        notify('Action Blocked', 'You cannot deactivate the currently active user.', 'warning')
        return
      }
      updateUser({ ...editing, ...normalizedForm })
      setModalOpen(false)
    } else {
      const created = addUser(normalizedForm)
      if (created) setModalOpen(false)
    }
  }

  const toggleStatus = (user: AppUser) => {
    if (!isMainAdmin && !can('userRoles', 'special')) {
      notify('Restricted Action', 'Only Main Admin or authorized admins can activate/deactivate accounts.', 'error')
      return
    }
    if (user.id === activeUser.id && user.status === 'Active') {
      notify('Cannot Deactivate Self', 'Switch active user before deactivating this account.', 'warning')
      return
    }
    updateUser({ ...user, status: user.status === 'Active' ? 'Inactive' : 'Active' })
  }

  const toggleAssignedCustomer = (custId: string) => {
    const current = new Set(form.assignedCustomerIds || [])
    if (current.has(custId)) current.delete(custId)
    else current.add(custId)
    setForm({ ...form, assignedCustomerIds: Array.from(current) })
  }

  const showSalesmanFields =
    form.portalAccess === 'salesman' || form.portalAccess === 'both' || form.role === 'Sales Executive'

  const viewingRoleDef = viewingUser ? roleMap.get(viewingUser.role) : undefined

  const mapRoleBadge = (c?: string): 'default' | 'blue' | 'green' | 'purple' | 'orange' | 'slate' => {
    if (c === 'navy') return 'default'
    if (c === 'emerald') return 'green'
    if (c === 'blue' || c === 'purple' || c === 'orange') return c
    return 'slate'
  }

  const columns: ColumnDef<AppUser>[] = [
    {
      key: 'name',
      header: 'User / Employee',
      sortValue: (u) => u.name,
      render: (u) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
            {u.name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
              <span>{u.name}</span>
              {u.employeeId && <Badge variant="slate" className="font-mono text-[10px]">{u.employeeId}</Badge>}
              {u.id === activeUser.id && <Badge variant="blue">Current Session</Badge>}
            </div>
            <div className="text-[11px] text-slate-500">
              {u.email} {u.phone ? `• ${u.phone}` : ''}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'portal',
      header: 'Portal Access',
      render: (u) => {
        const portal = u.portalAccess || (u.role === 'Sales Executive' ? 'salesman' : 'erp')
        return (
          <div className="space-y-1">
            <Badge variant={portal === 'salesman' ? 'blue' : portal === 'both' ? 'purple' : 'default'}>
              {portal === 'salesman' ? 'Salesman App' : portal === 'both' ? 'ERP + Salesman' : 'ERP Portal'}
            </Badge>
            {(portal === 'salesman' || portal === 'both') && (
              <div className="text-[11px] text-slate-500">
                {(u.assignedCustomerIds || []).length} assigned customers
              </div>
            )}
          </div>
        )
      },
    },
    {
      key: 'role',
      header: 'Role & Dept',
      sortValue: (u) => u.role,
      render: (u) => {
        const roleObj = roleMap.get(u.role)
        return (
          <div>
            <Badge variant={mapRoleBadge(roleObj?.color)}>{u.role}</Badge>
            <div className="mt-0.5 text-[11px] text-slate-500">{u.department}</div>
          </div>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (u) => u.status,
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => setViewingUser(u)} title="View Details">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {(isMainAdmin || can('userRoles', 'edit')) && (
            <Button size="sm" variant="ghost" onClick={() => openEdit(u)} title="Edit User / Assign Customers">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {isMainAdmin && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setResetTarget(u)
              }}
              title="Send Password Reset Email"
            >
              <KeyRound className="h-3.5 w-3.5 text-blue-600" />
            </Button>
          )}
          {(isMainAdmin || can('userRoles', 'special')) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => toggleStatus(u)}
              title={u.status === 'Active' ? 'Deactivate Account' : 'Activate Account'}
            >
              {u.status === 'Active' ? (
                <UserX className="h-3.5 w-3.5 text-red-600" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
              )}
            </Button>
          )}
        </div>
      ),
    },
  ]

  const filteredModalCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase()
    return state.customers.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.city.toLowerCase().includes(q)
    )
  }, [state.customers, custSearch])

  return (
    <div className="space-y-5">
      <PageHeader
        title="User Role & Salesman Management"
        subtitle="Manage ERP users, Salesman App accounts, employee links, assigned customers, and login credentials."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate('/admin/permissions')}>
              <ShieldCheck className="h-4 w-4" /> Permission Matrix
            </Button>
            {isMainAdmin ? (
              <>
                <Button variant="outline" size="sm" onClick={() => openAdd(true)}>
                  <Smartphone className="h-4 w-4 text-blue-600" /> Add Salesman Account
                </Button>
                <Button size="sm" onClick={() => openAdd(false)}>
                  <UserPlus className="h-4 w-4" /> Add New User
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" disabled title="Only Main Admin can add users">
                <Lock className="h-3.5 w-3.5" /> Add User (Main Admin Only)
              </Button>
            )}
          </div>
        }
      />

      {!isMainAdmin && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Signed in as <strong>{activeUser.name} ({activeUser.role})</strong>. Creating users, assigning salesman credentials, and resetting passwords are restricted to the <strong>Main Admin</strong>.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Total Users</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{state.users.length}</div>
            </div>
            <div className="rounded-lg bg-navy-900/10 p-2.5 text-navy-900">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Salesman App Users</div>
              <div className="text-2xl font-bold text-blue-700 tabular-nums">{salesmanCount}</div>
            </div>
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
              <Smartphone className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Active Accounts</div>
              <div className="text-2xl font-bold text-emerald-700 tabular-nums">{activeCount}</div>
            </div>
            <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Main Admin Users</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{mainAdminCount}</div>
            </div>
            <div className="rounded-lg bg-slate-100 p-2.5 text-slate-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'salesmen')}>
        <TabsList>
          <TabsTrigger value="all">All Users ({state.users.length})</TabsTrigger>
          <TabsTrigger value="salesmen">Salesman Management ({salesmanCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by name, Employee ID, username, email, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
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
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
          <option value="ALL">All Status</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        keyExtractor={(u) => u.id}
        emptyMessage="No users match the selected filters."
      />

      {/* Add / Edit User & Salesman Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit User — ${editing.name}` : 'Add New User / Salesman'}</DialogTitle>
            <DialogDescription>
              Configure login credentials, portal access, role permissions, and assigned customers for Salesmen.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveUser} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Full Name *</label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Priya Sawant"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Employee ID</label>
                <Input
                  value={form.employeeId || ''}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value.toUpperCase() })}
                  placeholder="e.g., EMP-S04"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Email Address *</label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="name@frednadental.demo"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Mobile Number</label>
                <Input
                  value={form.phone || ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98200 00000"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Login Username</label>
                <Input
                  value={form.username || ''}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="e.g., priya.s"
                />
              </div>
              {!editing && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Initial Password / PIN</label>
                  <Input
                    type="password"
                    value={form.password || ''}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Minimum 8 characters"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Portal Access</label>
                <Select
                  value={form.portalAccess || 'erp'}
                  onChange={(e) => setForm({ ...form, portalAccess: e.target.value as PortalAccess })}
                >
                  <option value="erp">ERP Portal Only</option>
                  <option value="salesman">Salesman Mobile App Only</option>
                  <option value="both">Both ERP & Salesman App</option>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Assigned Role</label>
                <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {state.roles.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Department / Zone</label>
                <Input
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="e.g., Pune Field Sales"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Account Status</label>
                <Select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as AppUser['status'] })}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </Select>
              </div>
            </div>

            {showSalesmanFields && (
              <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3.5 text-xs">
                <div className="font-semibold text-navy-900">Salesman App Controls & Assigned Customers</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.canEditOwnDraftOrders)}
                      onChange={(e) => setForm({ ...form, canEditOwnDraftOrders: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Allow editing own Draft orders</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.canDeleteOwnDraftOrders)}
                      onChange={(e) => setForm({ ...form, canDeleteOwnDraftOrders: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Allow deleting own Draft orders</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.canViewOutstanding)}
                      onChange={(e) => setForm({ ...form, canViewOutstanding: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Allow viewing customer outstanding balances</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.canApplyDiscount)}
                      onChange={(e) => setForm({ ...form, canApplyDiscount: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Allow applying line-item discount (%)</span>
                  </label>
                </div>

                <div className="space-y-2 border-t border-blue-200 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      Assigned Customers ({(form.assignedCustomerIds || []).length} selected)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, assignedCustomerIds: state.customers.map((c) => c.id) })}
                        className="text-[11px] font-medium text-blue-600 hover:underline"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, assignedCustomerIds: [] })}
                        className="text-[11px] font-medium text-slate-500 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <Input
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Filter customers by name, code or city..."
                    className="h-8 bg-white text-xs"
                  />
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded border border-slate-200 bg-white p-2">
                    {filteredModalCustomers.map((c) => {
                      const checked = (form.assignedCustomerIds || []).includes(c.id)
                      return (
                        <label
                          key={c.id}
                          className="flex cursor-pointer items-center justify-between rounded px-2 py-1 hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAssignedCustomer(c.id)}
                              className="h-3.5 w-3.5 rounded border-slate-300"
                            />
                            <span className="font-medium text-slate-800">{c.name}</span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-500">
                            {c.code} • {c.city}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editing ? 'Save User Changes' : 'Create Account'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Credentials Modal */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent className="max-w-sm">
          {resetTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Reset Password — {resetTarget.name}</DialogTitle>
                <DialogDescription>
                  Send a secure Supabase password reset link to <strong>{resetTarget.email}</strong>.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600">
                  For security, passwords are never set or stored in the browser. The user will choose a new password privately from the emailed link.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setResetTarget(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      const res = await resetUserPassword(resetTarget.id, '')
                      if (res.ok) setResetTarget(null)
                    }}
                  >
                    Send Reset Email
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* View User Details Modal */}
      <Dialog open={Boolean(viewingUser)} onOpenChange={(o) => !o && setViewingUser(null)}>
        <DialogContent className="max-w-2xl">
          {viewingUser && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewingUser.name}</span>
                  <StatusBadge status={viewingUser.status} />
                </DialogTitle>
                <DialogDescription>
                  {viewingUser.email} • {viewingUser.employeeId || viewingUser.id} • Role: {viewingUser.role}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <div className="text-slate-500">Username / Mobile</div>
                    <div className="font-medium text-slate-900">
                      {viewingUser.username || '—'} • {viewingUser.phone || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Portal Access</div>
                    <div className="font-medium text-slate-900">
                      {viewingUser.portalAccess === 'salesman'
                        ? 'Salesman App'
                        : viewingUser.portalAccess === 'both'
                          ? 'ERP + Salesman'
                          : 'ERP Portal'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Assigned Customers</div>
                    <div className="font-medium text-slate-900">
                      {(viewingUser.assignedCustomerIds || []).length} Accounts
                    </div>
                  </div>
                </div>

                {viewingRoleDef && (
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-slate-600">
                        <tr className="border-b border-slate-200">
                          <th className="px-3 py-2 text-left font-medium">Module</th>
                          <th className="px-2 py-2 text-center font-medium">Allowed Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewingRoleDef.permissions.map((perm) => {
                          const actions = [
                            perm.view && 'View',
                            perm.add && 'Add',
                            perm.edit && 'Edit',
                            perm.delete && 'Delete',
                            perm.approve && 'Approve',
                            perm.import && 'Import',
                            perm.export && 'Export',
                            perm.print && 'Print',
                            perm.bulkPrint && 'Bulk Print',
                            perm.generateInvoice && 'Invoice',
                            perm.special && (perm.specialLabel || 'Special'),
                          ].filter(Boolean) as string[]
                          return (
                            <tr key={perm.module}>
                              <td className="px-3 py-1.5 font-medium text-slate-800">{perm.label}</td>
                              <td className="px-2 py-1.5">
                                {actions.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {actions.map((a) => (
                                      <Badge key={a} variant="blue" className="text-[10px]">
                                        {a}
                                      </Badge>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">No Access</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => setViewingUser(null)}>
                    Close
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
