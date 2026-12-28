import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BadgeCheck, KeyRound, LogOut, Mail, Phone, ShieldCheck, Users } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { StatusBadge } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function SalesmanProfilePage() {
  const { activeUser, getScopedSalesmanCustomers, changeOwnPassword, logout } = useERP()
  const navigate = useNavigate()

  const assignedCustomers = getScopedSalesmanCustomers()

  const [currPass, setCurrPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [savingPass, setSavingPass] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (newPass !== confirmPass) {
      setMsg({ type: 'err', text: 'New password and confirm password do not match.' })
      return
    }
    setSavingPass(true)
    try {
      const res = await changeOwnPassword(currPass, newPass)
      if (!res.ok) {
        setMsg({ type: 'err', text: res.message })
        return
      }
      setCurrPass('')
      setNewPass('')
      setConfirmPass('')
      setMsg({ type: 'ok', text: res.message })
    } finally {
      setSavingPass(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/salesman/login', { replace: true })
  }

  return (
    <div className="space-y-4">
      {/* Salesman Profile Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-lg font-bold text-white">
              {(activeUser?.name || 'S')
                .split(' ')
                .map((p) => p[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">{activeUser?.name}</h1>
              <div className="font-mono text-xs font-semibold text-blue-600">
                {activeUser?.employeeId || 'EMP-SALES'} • {activeUser?.role}
              </div>
              <div className="text-[11px] text-slate-500">{activeUser?.department}</div>
            </div>
          </div>
          <StatusBadge status={activeUser?.status || 'Active'} />
        </div>

        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Phone className="h-3.5 w-3.5 text-slate-400" />
            <span>{activeUser?.phone || '—'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 text-slate-400" />
            <span>{activeUser?.email}</span>
          </div>
          <div className="flex items-center gap-2">
            <BadgeCheck className="h-3.5 w-3.5 text-blue-600" />
            <span>Username: <strong className="font-mono">{activeUser?.username || activeUser?.email}</strong></span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          <Badge variant={activeUser?.canEditOwnDraftOrders !== false ? 'green' : 'slate'}>
            {activeUser?.canEditOwnDraftOrders !== false ? 'Can Edit Drafts' : 'Draft Edit Locked'}
          </Badge>
          <Badge variant={activeUser?.canDeleteOwnDraftOrders ? 'green' : 'slate'}>
            {activeUser?.canDeleteOwnDraftOrders ? 'Can Delete Drafts' : 'Draft Delete Off'}
          </Badge>
          <Badge variant={activeUser?.canViewOutstanding !== false ? 'blue' : 'slate'}>
            {activeUser?.canViewOutstanding !== false ? 'Can View Balances' : 'Balances Hidden'}
          </Badge>
          <Badge variant={activeUser?.canApplyDiscount ? 'blue' : 'slate'}>
            {activeUser?.canApplyDiscount ? 'Can Apply Discounts' : 'Fixed Catalog Rates'}
          </Badge>
        </div>
      </div>

      {/* Assigned Customers */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Users className="h-4 w-4 text-blue-600" /> Assigned Customers
          </div>
          <Badge variant="blue">{assignedCustomers.length} Accounts</Badge>
        </div>
        <div className="max-h-48 space-y-1.5 overflow-y-auto">
          {assignedCustomers.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/salesman/customers/${c.id}`)}
              className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-left text-xs hover:border-blue-200"
            >
              <span className="font-medium text-slate-800">{c.name}</span>
              <span className="font-mono text-[11px] text-blue-600">{c.code}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Change Password */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <KeyRound className="h-4 w-4 text-blue-600" /> Change Password / PIN
        </div>

        {msg && (
          <div
            className={`mb-3 rounded-xl border px-3 py-2 text-xs ${
              msg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {msg.text}
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-600">Current Password / PIN</label>
            <Input
              type="password"
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              className="h-10 rounded-xl"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="font-medium text-slate-600">New Password / PIN</label>
              <Input
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="h-10 rounded-xl"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-slate-600">Confirm New Password</label>
              <Input
                type="password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                className="h-10 rounded-xl"
                required
              />
            </div>
          </div>
          <Button type="submit" variant="outline" disabled={savingPass} className="h-10 w-full rounded-xl">
            <ShieldCheck className="h-4 w-4" /> {savingPass ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      </div>

      {/* Logout Button */}
      <Button
        type="button"
        variant="destructive"
        onClick={handleLogout}
        className="h-11 w-full rounded-xl text-sm font-semibold"
      >
        <LogOut className="h-4 w-4" /> Logout from Salesman App
      </Button>
    </div>
  )
}
