import React, { useEffect, useMemo, useState } from 'react'
import { Check, Lock, Plus, Save, ShieldCheck, Users } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { ADMIN_MODULE_NAMES } from '@/data/seed'
import type { RoleDefinition, RoleModulePermission } from '@/types/erp'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type PermKey = 'view' | 'create' | 'edit' | 'export'

export function RoleManagementPage() {
  const { state, addRole, updateRole, notify } = useERP()
  const [selectedId, setSelectedId] = useState<string>(state.roles[0]?.id || '')
  const [draft, setDraft] = useState<RoleDefinition | null>(state.roles[0] || null)
  const [createOpen, setCreateOpen] = useState(false)

  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newColor, setNewColor] = useState<RoleDefinition['color']>('blue')

  const selectedRole = useMemo(
    () => state.roles.find((r) => r.id === selectedId) || state.roles[0] || null,
    [state.roles, selectedId]
  )

  useEffect(() => {
    if (selectedRole) {
      setDraft(JSON.parse(JSON.stringify(selectedRole)) as RoleDefinition)
    }
  }, [selectedRole])

  const userCountByRole = useMemo(() => {
    const map = new Map<string, number>()
    state.users.forEach((u) => map.set(u.role, (map.get(u.role) || 0) + 1))
    return map
  }, [state.users])

  const togglePermission = (moduleIndex: number, key: PermKey) => {
    if (!draft) return
    const nextPerms = draft.permissions.map((p, idx) => {
      if (idx !== moduleIndex) return p
      const nextVal = !p[key]
      const updated: RoleModulePermission = { ...p, [key]: nextVal }
      // Enabling create/edit/export automatically enables view
      if (key !== 'view' && nextVal) updated.view = true
      // Disabling view clears create/edit/export
      if (key === 'view' && !nextVal) {
        updated.create = false
        updated.edit = false
        updated.export = false
      }
      return updated
    })
    setDraft({ ...draft, permissions: nextPerms })
  }

  const applyPreset = (preset: 'full' | 'readonly') => {
    if (!draft) return
    setDraft({
      ...draft,
      permissions: draft.permissions.map((p) => ({
        ...p,
        view: true,
        create: preset === 'full',
        edit: preset === 'full',
        export: preset === 'full',
      })),
    })
  }

  const handleSaveRole = () => {
    if (!draft) return
    updateRole(draft)
  }

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) {
      notify('Role Name Required', 'Enter a name for the new role.', 'error')
      return
    }
    const created = addRole({
      name: newName.trim(),
      description: newDesc.trim() || 'Custom ERP role with tailored module permissions.',
      isSystem: false,
      color: newColor,
      permissions: ADMIN_MODULE_NAMES.map((module) => ({
        module,
        view: module === 'Dashboard',
        create: false,
        edit: false,
        export: false,
      })),
    })
    setSelectedId(created.id)
    setCreateOpen(false)
    setNewName('')
    setNewDesc('')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Role Management & Permissions"
        subtitle="Define granular module permissions (View, Create, Edit, Export) across Fredna Dental Systems ERP"
        actions={
          <Button variant="accent" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Create Role
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Roles List */}
        <div className="space-y-2.5 lg:col-span-4">
          {state.roles.map((role) => {
            const isSelected = selectedRole?.id === role.id
            const members = userCountByRole.get(role.name) || 0
            const enabledModules = role.permissions.filter((p) => p.view).length
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedId(role.id)}
                className={cn(
                  'w-full rounded-lg border p-3.5 text-left transition-all',
                  isSelected
                    ? 'border-blue-600 bg-blue-50/50 shadow-sm ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      className={cn('h-4 w-4', isSelected ? 'text-blue-600' : 'text-slate-400')}
                    />
                    <span className="text-sm font-semibold text-slate-900">{role.name}</span>
                  </div>
                  {role.isSystem ? (
                    <Badge variant="slate" className="gap-1 text-[10px]">
                      <Lock className="h-2.5 w-2.5" /> System
                    </Badge>
                  ) : (
                    <Badge variant="purple" className="text-[10px]">Custom</Badge>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{role.description}</p>
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" /> {members} {members === 1 ? 'user' : 'users'}
                  </span>
                  <span>
                    {enabledModules} / {role.permissions.length} modules enabled
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {/* Permission Matrix */}
        <div className="lg:col-span-8">
          {draft && (
            <Card>
              <CardHeader className="flex flex-col gap-3 border-b bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">{draft.name} — Permission Matrix</CardTitle>
                  <CardDescription>{draft.description}</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => applyPreset('readonly')}>
                    Read-Only
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => applyPreset('full')}>
                    Full Access
                  </Button>
                  <Button size="sm" variant="accent" onClick={handleSaveRole}>
                    <Save className="h-3.5 w-3.5" /> Save Permissions
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="p-3 text-left font-semibold">ERP Module</th>
                      <th className="p-3 text-center font-semibold w-24">View</th>
                      <th className="p-3 text-center font-semibold w-24">Create</th>
                      <th className="p-3 text-center font-semibold w-24">Edit</th>
                      <th className="p-3 text-center font-semibold w-28">Export / Print</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draft.permissions.map((perm, idx) => (
                      <tr key={perm.module} className="hover:bg-slate-50/60">
                        <td className="p-3 font-medium text-slate-900">{perm.module}</td>
                        {(['view', 'create', 'edit', 'export'] as const).map((key) => {
                          const active = perm[key]
                          return (
                            <td key={key} className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => togglePermission(idx, key)}
                                className={cn(
                                  'inline-flex h-6 w-6 items-center justify-center rounded border transition-colors',
                                  active
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-300 bg-white text-transparent hover:border-slate-400'
                                )}
                                aria-label={`${perm.module} ${key}`}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Create Role Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Custom Role</DialogTitle>
            <DialogDescription>
              Create a new access role and customize its module permissions in the matrix.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRole} className="space-y-3 text-xs">
            <div>
              <label className="font-medium text-slate-700">Role Name *</label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Regional Channel Manager"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Badge Color</label>
              <Select
                value={newColor}
                onChange={(e) => setNewColor(e.target.value as RoleDefinition['color'])}
              >
                <option value="blue">Blue</option>
                <option value="emerald">Emerald</option>
                <option value="purple">Purple</option>
                <option value="orange">Orange</option>
                <option value="navy">Navy</option>
              </Select>
            </div>
            <div>
              <label className="font-medium text-slate-700">Description</label>
              <Textarea
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Describe responsibilities and allowed modules..."
              />
            </div>
            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">Create Role</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
