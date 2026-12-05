import React, { useState } from 'react'
import { RotateCcw, Save } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function CompanyProfilePage() {
  const { state, updateCompanySettings, resetDemoData } = useERP()
  const [form, setForm] = useState(state.companySettings)
  const [resetOpen, setResetOpen] = useState(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateCompanySettings(form)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Company Profile & Demo Controls"
        subtitle="Demo company placeholder details (do not represent statutory filings) & localStorage reset control"
        actions={
          <Button variant="destructive" size="sm" onClick={() => setResetOpen(true)}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Fredna Dental Systems — Organization Settings (Demo Placeholder)</CardTitle>
          <CardDescription>Changes persist in your browser during presentation and reflect on printed GST invoices.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div><label className="font-medium">Company Name</label><Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
            <div><label className="font-medium">GSTIN (Placeholder)</label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
            <div><label className="font-medium">Phone</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="font-medium">Email</label><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="font-medium">Registered Address</label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            <div><label className="font-medium">Bank Name (Placeholder)</label><Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></div>
            <div><label className="font-medium">Account Number</label><Input value={form.bankAccountNo} onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })} /></div>
            <div><label className="font-medium">IFSC Code</label><Input value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} /></div>
            <div><label className="font-medium">UPI ID</label><Input value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} /></div>
            <div className="flex justify-end sm:col-span-2 pt-2">
              <Button type="submit" variant="accent"><Save className="h-3.5 w-3.5" /> Save Company Profile</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Demo Data?</DialogTitle>
            <DialogDescription>
              This will restore all 43 FDS products (13,257 units), 50 orders, 60 invoices, 40 receipts, batches, and ledgers back to the clean initial presentation state.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                resetDemoData()
                setResetOpen(false)
              }}
            >
              Confirm Reset Demo Data
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function InvoiceConfigPage() {
  const { state, updateCompanySettings } = useERP()
  const [form, setForm] = useState(state.companySettings)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateCompanySettings(form)
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Invoice & Document Numbering Configuration" subtitle="Configure document prefixes and default GST invoice terms" />
      <Card>
        <CardContent className="pt-4">
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div><label className="font-medium">Sales Invoice Prefix</label><Input value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} /></div>
            <div><label className="font-medium">Sales Order Prefix</label><Input value={form.orderPrefix} onChange={(e) => setForm({ ...form, orderPrefix: e.target.value })} /></div>
            <div><label className="font-medium">Receipt Prefix</label><Input value={form.receiptPrefix} onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value })} /></div>
            <div className="sm:col-span-3">
              <label className="font-medium">Default Invoice Terms & Conditions</label>
              <Textarea rows={4} value={form.defaultTerms} onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })} />
            </div>
            <div className="flex justify-end sm:col-span-3">
              <Button type="submit" variant="accent"><Save className="h-3.5 w-3.5" /> Save Configuration</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export function UsersPermissionsPage() {
  const { state } = useERP()
  return (
    <div className="space-y-4">
      <PageHeader title="Users & Role Permissions (Demo Preview)" subtitle="Role-based access preview for management, finance, sales & warehouse staff" />
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-left">User Name</th>
                <th className="p-3 text-left">Email</th>
                <th className="p-3 text-left">Role</th>
                <th className="p-3 text-left">Department</th>
                <th className="p-3 text-left">Assigned Permissions</th>
                <th className="p-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {state.users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3 font-semibold text-slate-900">{u.name}</td>
                  <td className="p-3 text-slate-500">{u.email}</td>
                  <td className="p-3 font-medium text-navy-900">{u.role}</td>
                  <td className="p-3">{u.department}</td>
                  <td className="p-3">{u.permissions.join(', ')}</td>
                  <td className="p-3 text-right"><StatusBadge status={u.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}

export function FinancialYearPage() {
  const { state, updateCompanySettings } = useERP()
  const [start, setStart] = useState(state.companySettings.financialYearStart)
  const [end, setEnd] = useState(state.companySettings.financialYearEnd)

  return (
    <div className="space-y-4">
      <PageHeader title="Financial Year Settings" subtitle="Indian April–March fiscal period used across accounting reports & Tally exports" />
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Active Accounting Period: FY 2026–27</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="font-medium">Books Beginning From</label><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div><label className="font-medium">Financial Year End</label><Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          <Button variant="accent" size="sm" onClick={() => updateCompanySettings({ financialYearStart: start, financialYearEnd: end })}>
            <Save className="h-3.5 w-3.5" /> Save Financial Year
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
