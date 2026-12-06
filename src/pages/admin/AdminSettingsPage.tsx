import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, FileText, Landmark, RotateCcw, Save, ShieldCheck, Sliders, Tag, Users } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function AdminSettingsPage() {
  const { state, updateCompanySettings, resetDemoData } = useERP()
  const navigate = useNavigate()
  const [form, setForm] = useState(state.companySettings)
  const [resetOpen, setResetOpen] = useState(false)

  useEffect(() => {
    setForm(state.companySettings)
  }, [state.companySettings])

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateCompanySettings(form)
  }

  const totalUnits = state.products.reduce((s, p) => s + p.currentStock, 0)

  return (
    <div className="space-y-4">
      <PageHeader
        title="System & Company Settings"
        subtitle="Configure Fredna Dental Systems organization profile, GSTIN, invoice numbering, bank details, and demo state"
        actions={
          <Button variant="destructive" size="sm" onClick={() => setResetOpen(true)}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
          </Button>
        }
      />

      <Tabs defaultValue="company">
        <TabsList>
          <TabsTrigger value="company" className="gap-1.5">
            <Building2 className="h-3.5 w-3.5" /> Company & GSTIN
          </TabsTrigger>
          <TabsTrigger value="numbering" className="gap-1.5">
            <FileText className="h-3.5 w-3.5" /> Invoice & Numbering
          </TabsTrigger>
          <TabsTrigger value="bank" className="gap-1.5">
            <Landmark className="h-3.5 w-3.5" /> Bank & UPI
          </TabsTrigger>
          <TabsTrigger value="system" className="gap-1.5">
            <Sliders className="h-3.5 w-3.5" /> Demo & Governance
          </TabsTrigger>
        </TabsList>

        {/* Company & GSTIN Profile */}
        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>Organization & Statutory Profile</CardTitle>
              <CardDescription>
                Details saved here appear immediately on A4 GST Tax Invoices, PDFs, and Tally XML exports.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="font-medium text-slate-700">Company Legal Name</label>
                  <Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Active Branch</label>
                  <Input value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">GSTIN</label>
                  <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">PAN</label>
                  <Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Drug / Medical Device License No.</label>
                  <Input value={form.drugLicenseNo} onChange={(e) => setForm({ ...form, drugLicenseNo: e.target.value })} />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="font-medium text-slate-700">Registered Address</label>
                  <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">City</label>
                  <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">State & GST Code</label>
                  <div className="flex gap-2">
                    <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                    <Input
                      value={form.stateCode}
                      onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
                      className="w-20"
                      placeholder="27"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-medium text-slate-700">Pincode</label>
                  <Input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Phone</label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Email</label>
                  <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Website</label>
                  <Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                </div>
                <div className="flex justify-end border-t pt-3 sm:col-span-2 lg:col-span-3">
                  <Button type="submit" variant="accent">
                    <Save className="h-3.5 w-3.5" /> Save Organization Settings
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Document Numbering & Terms */}
        <TabsContent value="numbering">
          <Card>
            <CardHeader>
              <CardTitle>Document Series, Financial Year & Invoice Terms</CardTitle>
              <CardDescription>
                Configure auto-increment prefixes for GST invoices, sales orders, receipts, and fiscal period.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <label className="font-medium text-slate-700">Sales Invoice Prefix</label>
                  <Input value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Sales Order Prefix</label>
                  <Input value={form.orderPrefix} onChange={(e) => setForm({ ...form, orderPrefix: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Receipt Prefix</label>
                  <Input value={form.receiptPrefix} onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Purchase Order Prefix</label>
                  <Input value={form.poPrefix} onChange={(e) => setForm({ ...form, poPrefix: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Financial Year Start</label>
                  <Input
                    type="date"
                    value={form.financialYearStart}
                    onChange={(e) => setForm({ ...form, financialYearStart: e.target.value })}
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Financial Year End</label>
                  <Input
                    type="date"
                    value={form.financialYearEnd}
                    onChange={(e) => setForm({ ...form, financialYearEnd: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="font-medium text-slate-700">Default A4 Invoice Terms & Conditions</label>
                  <Textarea
                    rows={4}
                    value={form.defaultTerms}
                    onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
                  />
                </div>
                <div className="flex justify-end border-t pt-3 sm:col-span-3">
                  <Button type="submit" variant="accent">
                    <Save className="h-3.5 w-3.5" /> Save Numbering & Terms
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Bank & UPI */}
        <TabsContent value="bank">
          <Card>
            <CardHeader>
              <CardTitle>Company Bank & UPI Details</CardTitle>
              <CardDescription>
                Printed in the payment instructions section on A4 GST invoices and downloadable PDFs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div>
                  <label className="font-medium text-slate-700">Bank Name</label>
                  <Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Account Number</label>
                  <Input value={form.bankAccountNo} onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">IFSC Code</label>
                  <Input value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Branch</label>
                  <Input value={form.bankBranch} onChange={(e) => setForm({ ...form, bankBranch: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-medium text-slate-700">Business UPI ID</label>
                  <Input value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} />
                </div>
                <div className="flex justify-end border-t pt-3 sm:col-span-2">
                  <Button type="submit" variant="accent">
                    <Save className="h-3.5 w-3.5" /> Save Bank Details
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Demo & Governance */}
        <TabsContent value="system" className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="cursor-pointer hover:border-blue-300" onClick={() => navigate('/admin/users')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Users className="h-4 w-4 text-blue-600" /> User Roles
                </CardTitle>
                <CardDescription>{state.users.length} configured ERP accounts</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-blue-600 font-medium">Manage Team Access →</CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-blue-300" onClick={() => navigate('/admin/roles')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" /> Role Management
                </CardTitle>
                <CardDescription>{state.roles.length} permission roles defined</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-blue-600 font-medium">Edit Permission Matrix →</CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-blue-300" onClick={() => navigate('/admin/channel-pricing')}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Tag className="h-4 w-4 text-purple-600" /> Channel Pricing
                </CardTitle>
                <CardDescription>{state.priceLists.length} B2B pricing tiers</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-blue-600 font-medium">Configure Channel Rates →</CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Local Demo Store Summary</CardTitle>
              <CardDescription>
                All changes persist locally in browser storage (`fredna_dental_erp_demo_v3`).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
                <div>
                  <div className="text-slate-500">FDS SKUs</div>
                  <div className="font-bold text-slate-900">{state.products.length} Products</div>
                </div>
                <div>
                  <div className="text-slate-500">Total Stock</div>
                  <div className="font-bold text-slate-900">{totalUnits.toLocaleString('en-IN')} Units</div>
                </div>
                <div>
                  <div className="text-slate-500">Sales Orders</div>
                  <div className="font-bold text-slate-900">{state.salesOrders.length} Orders</div>
                </div>
                <div>
                  <div className="text-slate-500">GST Invoices</div>
                  <div className="font-bold text-slate-900">{state.salesInvoices.length} Invoices</div>
                </div>
              </div>
              <Button variant="destructive" size="sm" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Restore Initial Demo Data
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Demo Data?</DialogTitle>
            <DialogDescription>
              Restores all 43 FDS products (13,257 units), orders, invoices, payments, roles, channel pricing, and settings back to the clean initial presentation state.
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
              Confirm Reset
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
