import React, { useEffect, useMemo, useState } from 'react'
import { History, Lock, Plus, Save, Search, ShieldCheck } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { ERP_MODULES } from '@/data/seed'
import type { PermissionAction, RoleDefinition, RoleModulePermission } from '@/types/erp'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

const ACTION_COLUMNS: Array<{ key: PermissionAction; label: string; short: string }> = [
  { key: 'view', label: 'View', short: 'View' },
  { key: 'add', label: 'Add', short: 'Add' },
  { key: 'edit', label: 'Edit', short: 'Edit' },
  { key: 'delete', label: 'Delete', short: 'Del' },
  { key: 'approve', label: 'Approve', short: 'Appr' },
  { key: 'import', label: 'Import', short: 'Imp' },
  { key: 'export', label: 'Export', short: 'Exp' },
  { key: 'print', label: 'Print', short: 'Prt' },
  { key: 'bulkPrint', label: 'Bulk Print', short: 'Bulk' },
  { key: 'generateInvoice', label: 'Generate Invoice', short: 'Inv' },
  { key: 'special', label: 'Special Action', short: 'Spec' },
]

export function UserManagementPage() {
  const { state, isMainAdmin, can, addRole, updateRole, notify } = useERP()
  const [tab, setTab] = useState<'matrix' | 'audit'>('matrix')
  const [selectedRoleId, setSelectedRoleId] = useState(state.roles[1]?.id || state.roles[0]?.id || '')
  const [draftPerms, setDraftPerms] = useState<RoleModulePermission[]>([])
  const [newRoleOpen, setNewRoleOpen] = useState(false)
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleDesc, setNewRoleDesc] = useState('')
  const [newRoleColor, setNewRoleColor] = useState<RoleDefinition['color']>('blue')

  const [auditSearch, setAuditSearch] = useState('')
  const [auditModule, setAuditModule] = useState('ALL')

  const selectedRole = useMemo(
    () => state.roles.find((r) => r.id === selectedRoleId) || state.roles[0],
    [state.roles, selectedRoleId]
  )

  useEffect(() => {
    if (!selectedRole) return
    const existingMap = new Map(selectedRole.permissions.map((p) => [p.module, p]))
    const normalized: RoleModulePermission[] = ERP_MODULES.map((def) => {
      const prev = existingMap.get(def.module)
      return {
        module: def.module,
        label: def.label,
        specialLabel: def.specialLabel,
        view: prev?.view ?? false,
        add: prev?.add ?? false,
        edit: prev?.edit ?? false,
        delete: prev?.delete ?? false,
        approve: prev?.approve ?? false,
        import: prev?.import ?? false,
        export: prev?.export ?? false,
        print: prev?.print ?? false,
        bulkPrint: prev?.bulkPrint ?? false,
        generateInvoice: prev?.generateInvoice ?? false,
        special: prev?.special ?? false,
      }
    })
    setDraftPerms(normalized)
  }, [selectedRole])

  const canModifyMatrix = (isMainAdmin || can('userManagement', 'edit')) && !selectedRole?.isMainAdmin

  const toggleCell = (moduleIndex: number, action: PermissionAction) => {
    if (!canModifyMatrix) return
    setDraftPerms((prev) =>
      prev.map((row, idx) => {
        if (idx !== moduleIndex) return row
        const nextVal = !row[action]
        // Automatically enable View if granting any mutating permission
        return {
          ...row,
          [action]: nextVal,
          ...(action !== 'view' && nextVal ? { view: true } : {}),
          ...(action === 'view' && !nextVal
            ? {
                add: false,
                edit: false,
                delete: false,
                approve: false,
                import: false,
                export: false,
                print: false,
                bulkPrint: false,
                generateInvoice: false,
                special: false,
              }
            : {}),
        }
      })
    )
  }

  const setRowPreset = (moduleIndex: number, preset: 'all' | 'readonly' | 'none') => {
    if (!canModifyMatrix) return
    setDraftPerms((prev) =>
      prev.map((row, idx) => {
        if (idx !== moduleIndex) return row
        if (preset === 'none') {
          return {
            ...row,
            view: false,
            add: false,
            edit: false,
            delete: false,
            approve: false,
            import: false,
            export: false,
            print: false,
            bulkPrint: false,
            generateInvoice: false,
            special: false,
          }
        }
        if (preset === 'readonly') {
          return {
            ...row,
            view: true,
            add: false,
            edit: false,
            delete: false,
            approve: false,
            import: false,
            export: true,
            print: true,
            bulkPrint: false,
            generateInvoice: false,
            special: false,
          }
        }
        return {
          ...row,
          view: true,
          add: true,
          edit: true,
          delete: true,
          approve: true,
          import: true,
          export: true,
          print: true,
          bulkPrint: true,
          generateInvoice: true,
          special: Boolean(row.specialLabel),
        }
      })
    )
  }

  const savePermissions = () => {
    if (!selectedRole || !canModifyMatrix) return
    updateRole({ ...selectedRole, permissions: draftPerms })
  }

  const createCustomRole = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isMainAdmin && !can('userManagement', 'add')) {
      notify('Restricted Action', 'Only Main Admin can create roles.', 'error')
      return
    }
    if (!newRoleName.trim()) return
    const created = addRole({
      name: newRoleName.trim(),
      description: newRoleDesc.trim() || 'Custom departmental ERP role',
      color: newRoleColor,
      isMainAdmin: false,
      isSystem: false,
      permissions: ERP_MODULES.map((m) => ({
        module: m.module,
        label: m.label,
        specialLabel: m.specialLabel,
        view: m.module === 'dashboard' || m.module === 'downloads',
        add: false,
        edit: false,
        delete: false,
        approve: false,
        import: false,
        export: false,
        print: false,
        bulkPrint: false,
        generateInvoice: false,
        special: false,
      })),
    })
    setSelectedRoleId(created.id)
    setNewRoleName('')
    setNewRoleDesc('')
    setNewRoleOpen(false)
  }

  const auditModules = useMemo(
    () => Array.from(new Set(state.auditTrail.map((a) => a.module))),
    [state.auditTrail]
  )

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase()
    return state.auditTrail.filter((entry) => {
      if (auditModule !== 'ALL' && entry.module !== auditModule) return false
      if (!q) return true
      return (
        entry.userName.toLowerCase().includes(q) ||
        entry.referenceNumber.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q)
      )
    })
  }, [state.auditTrail, auditSearch, auditModule])

  const mapRoleBadge = (c?: string): 'default' | 'blue' | 'green' | 'purple' | 'orange' | 'slate' => {
    if (c === 'navy') return 'default'
    if (c === 'emerald') return 'green'
    if (c === 'blue' || c === 'purple' || c === 'orange') return c
    return 'slate'
  }

  const auditColumns: ColumnDef<(typeof state.auditTrail)[number]>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortValue: (a) => a.timestamp,
      render: (a) => <span className="font-mono text-xs text-slate-500">{a.timestamp}</span>,
    },
    {
      key: 'user',
      header: 'User & Role',
      sortValue: (a) => a.userName,
      render: (a) => (
        <div>
          <div className="font-medium text-slate-900">{a.userName}</div>
          <div className="text-[11px] text-slate-500">{a.userRole}</div>
        </div>
      ),
    },
    {
      key: 'module',
      header: 'Module',
      sortValue: (a) => a.module,
      render: (a) => <Badge variant="blue">{a.module}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      sortValue: (a) => a.action,
      render: (a) => <span className="font-semibold text-slate-800">{a.action}</span>,
    },
    {
      key: 'ref',
      header: 'Document Ref',
      render: (a) => <span className="font-mono text-xs font-semibold text-navy-900">{a.referenceNumber}</span>,
    },
    {
      key: 'details',
      header: 'Audit Details',
      render: (a) => <span className="text-xs text-slate-600">{a.details}</span>,
    },
  ]

  const assignedUsersCount = state.users.filter((u) => u.role === selectedRole?.name).length

  return (
    <div className="space-y-5">
      <PageHeader
        title="User Management"
        subtitle="Assign granular module and action permissions per role, and inspect system audit logs."
        actions={
          <div className="flex flex-wrap gap-2">
            {(isMainAdmin || can('userManagement', 'add')) && (
              <Button variant="outline" size="sm" onClick={() => setNewRoleOpen(true)}>
                <Plus className="h-4 w-4" /> New Custom Role
              </Button>
            )}
            {tab === 'matrix' && canModifyMatrix && (
              <Button size="sm" onClick={savePermissions}>
                <Save className="h-4 w-4" /> Save Role Permissions
              </Button>
            )}
          </div>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'matrix' | 'audit')}>
        <TabsList>
          <TabsTrigger value="matrix" className="gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Role Permission Matrix
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5">
            <History className="h-3.5 w-3.5" /> Audit Trail ({state.auditTrail.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'matrix' ? (
        <div className="space-y-4">
          {/* Role Selector Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {state.roles.map((r) => {
              const selected = r.id === selectedRole?.id
              const userCount = state.users.filter((u) => u.role === r.name).length
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`rounded-lg border p-3 text-left transition-all ${
                    selected
                      ? 'border-navy-900 bg-navy-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs">{r.name}</span>
                    {r.isMainAdmin && (
                      <Badge variant={selected ? 'blue' : 'default'} className="text-[10px]">
                        Full Admin
                      </Badge>
                    )}
                  </div>
                  <p className={`mt-1 line-clamp-2 text-[11px] ${selected ? 'text-slate-200' : 'text-slate-500'}`}>
                    {r.description}
                  </p>
                  <div className={`mt-2 text-[10px] font-medium ${selected ? 'text-blue-200' : 'text-slate-400'}`}>
                    {userCount} assigned user{userCount === 1 ? '' : 's'}
                  </div>
                </button>
              )
            })}
          </div>

          {selectedRole && (
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <span>Permissions for {selectedRole.name}</span>
                    <Badge variant={mapRoleBadge(selectedRole.color)}>{assignedUsersCount} Users</Badge>
                  </CardTitle>
                  <CardDescription>{selectedRole.description}</CardDescription>
                </div>
                {selectedRole.isMainAdmin ? (
                  <div className="flex items-center gap-1.5 rounded-md bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                    <Lock className="h-3.5 w-3.5" /> Main Admin always has unrestricted permissions across all modules.
                  </div>
                ) : !isMainAdmin && !can('userManagement', 'edit') ? (
                  <div className="flex items-center gap-1.5 rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                    <Lock className="h-3.5 w-3.5" /> Read-only view. Only Main Admin can modify role permissions.
                  </div>
                ) : null}
              </CardHeader>

              <CardContent className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2.5 text-left font-semibold">Module</th>
                      {ACTION_COLUMNS.map((col) => (
                        <th key={col.key} className="px-2 py-2.5 text-center font-semibold" title={col.label}>
                          {col.short}
                        </th>
                      ))}
                      {canModifyMatrix && <th className="px-3 py-2.5 text-right font-semibold">Quick Set</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftPerms.map((row, idx) => (
                      <tr key={row.module} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{row.label}</div>
                          {row.specialLabel && (
                            <div className="text-[10px] text-blue-600">Special: {row.specialLabel}</div>
                          )}
                        </td>
                        {ACTION_COLUMNS.map((col) => {
                          const disabled =
                            !canModifyMatrix || (col.key === 'special' && !row.specialLabel)
                          return (
                            <td key={col.key} className="px-2 py-2 text-center">
                              {col.key === 'special' && !row.specialLabel ? (
                                <span className="text-slate-300">—</span>
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={Boolean(row[col.key])}
                                  disabled={disabled}
                                  onChange={() => toggleCell(idx, col.key)}
                                  className="h-4 w-4 cursor-pointer rounded border-slate-300 text-navy-900 disabled:cursor-not-allowed disabled:opacity-60"
                                  title={`${row.label}: ${col.key === 'special' ? row.specialLabel : col.label}`}
                                />
                              )}
                            </td>
                          )
                        })}
                        {canModifyMatrix && (
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => setRowPreset(idx, 'all')}
                                className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100"
                              >
                                Full
                              </button>
                              <button
                                type="button"
                                onClick={() => setRowPreset(idx, 'readonly')}
                                className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100"
                              >
                                Read
                              </button>
                              <button
                                type="button"
                                onClick={() => setRowPreset(idx, 'none')}
                                className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-red-600 hover:bg-red-50"
                              >
                                None
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search audit logs by user, document ref, or details..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={auditModule} onChange={(e) => setAuditModule(e.target.value)} className="w-48">
              <option value="ALL">All Modules</option>
              {auditModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          <DataTable
            data={filteredAudit}
            columns={auditColumns}
            keyExtractor={(a) => a.id}
            emptyMessage="No audit entries recorded yet."
          />
        </div>
      )}

      {/* New Role Modal */}
      <Dialog open={newRoleOpen} onOpenChange={setNewRoleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Custom ERP Role</DialogTitle>
            <DialogDescription>
              Define a new role, then configure its module permissions in the matrix.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={createCustomRole} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Role Name *</label>
              <Input
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="e.g., Surgical Guide Coordinator"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Description</label>
              <Input
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                placeholder="Scope of responsibilities..."
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Badge Color</label>
              <Select
                value={newRoleColor}
                onChange={(e) => setNewRoleColor(e.target.value as RoleDefinition['color'])}
              >
                <option value="blue">Blue</option>
                <option value="emerald">Emerald</option>
                <option value="purple">Purple</option>
                <option value="orange">Orange</option>
                <option value="navy">Navy</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setNewRoleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Role</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
