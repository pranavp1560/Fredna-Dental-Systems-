import React, { useState } from 'react'
import {
  Building2,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  Hash,
  Landmark,
  PackageCheck,
  Plus,
  Power,
  Receipt,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Star,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import type { BankAccount, CompanySettings, GSTRate, UnitOfMeasurement } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function SettingsPage() {
  const {
    state,
    can,
    isMainAdmin,
    updateCompanySettings,
    addBankAccount,
    updateBankAccount,
    toggleBankAccountStatus,
    setDefaultBankAccount,
    resetDemoData,
    notify,
  } = useERP()

  const [tab, setTab] = useState<'company' | 'tax' | 'invoice' | 'numbering' | 'banks' | 'preferences'>('company')
  const [form, setForm] = useState<CompanySettings>(state.companySettings)

  // Bank Account inline editor state
  const [bankEditorOpen, setBankEditorOpen] = useState(false)
  const [editingBank, setEditingBank] = useState<BankAccount | null>(null)
  const [bankForm, setBankForm] = useState<Omit<BankAccount, 'id'>>({
    accountName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    branchName: '',
    accountType: 'Current',
    upiId: '',
    isDefault: false,
    status: 'Active',
  })

  const canEdit = isMainAdmin || can('settings', 'edit')

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) {
      notify('Permission Denied', 'You do not have permission to update system settings.', 'error')
      return
    }
    updateCompanySettings(form)
  }

  const openAddBank = () => {
    setEditingBank(null)
    setBankForm({
      accountName: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      branchName: '',
      accountType: 'Current',
      upiId: '',
      isDefault: state.bankAccounts.length === 0,
      status: 'Active',
    })
    setBankEditorOpen(true)
  }

  const openEditBank = (b: BankAccount) => {
    setEditingBank(b)
    const { id: _id, ...rest } = b
    setBankForm(rest)
    setBankEditorOpen(true)
  }

  const saveBank = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) {
      notify('Permission Denied', 'You do not have permission to modify bank accounts.', 'error')
      return
    }
    if (!bankForm.accountName.trim() || !bankForm.bankName.trim() || !bankForm.accountNumber.trim() || !bankForm.ifscCode.trim()) {
      notify('Missing Fields', 'Account Name, Bank Name, Account Number, and IFSC Code are required.', 'warning')
      return
    }
    if (editingBank) {
      updateBankAccount({ ...bankForm, id: editingBank.id })
    } else {
      addBankAccount(bankForm)
    }
    setBankEditorOpen(false)
  }

  const defaultBank = state.bankAccounts.find((b) => b.isDefault)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Centralized company details, GST/tax setup, invoice preferences, document numbering, bank accounts, and import/export defaults."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetDemoData()
                setTimeout(() => window.location.reload(), 150)
              }}
            >
              <RotateCcw className="h-4 w-4" /> Reset Demo Data
            </Button>
            {canEdit && tab !== 'banks' && (
              <Button size="sm" onClick={handleSave}>
                <Save className="h-4 w-4" /> Save Settings
              </Button>
            )}
          </div>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="company" className="gap-1.5">
            <Building2 className="h-3.5 w-3.5" /> Company Details
          </TabsTrigger>
          <TabsTrigger value="tax" className="gap-1.5">
            <Receipt className="h-3.5 w-3.5" /> GST / Tax Config
          </TabsTrigger>
          <TabsTrigger value="invoice" className="gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Invoice & Workflow
          </TabsTrigger>
          <TabsTrigger value="numbering" className="gap-1.5">
            <Hash className="h-3.5 w-3.5" /> Document Numbering
          </TabsTrigger>
          <TabsTrigger value="banks" className="gap-1.5">
            <Landmark className="h-3.5 w-3.5" /> Bank Accounts ({state.bankAccounts.length})
          </TabsTrigger>
          <TabsTrigger value="preferences" className="gap-1.5">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Product & Import/Export
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'banks' ? (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Company Bank Accounts</CardTitle>
                <CardDescription>
                  Manage multiple settlement bank accounts used across Invoices, Customer Payments, and Company Invoice Details.
                  {defaultBank ? ` Active Default: ${defaultBank.accountName} (${defaultBank.bankName})` : ''}
                </CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" onClick={openAddBank}>
                  <Plus className="h-4 w-4" /> Add Bank Account
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b border-t border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Account Name</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Bank & Branch</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Account Number / IFSC</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Type & UPI</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Default</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.bankAccounts.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{b.accountName}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{b.bankName}</div>
                        <div className="text-[11px] text-slate-500">{b.branchName}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <div className="text-slate-900">{b.accountNumber}</div>
                        <div className="text-[11px] text-slate-500">IFSC: {b.ifscCode}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="slate">{b.accountType}</Badge>
                        {b.upiId && <div className="mt-0.5 text-[11px] text-slate-500">UPI: {b.upiId}</div>}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {b.isDefault ? (
                          <Badge variant="green">
                            <CheckCircle2 className="mr-1 h-3 w-3" /> Yes (Default)
                          </Badge>
                        ) : (
                          <span className="text-slate-400">No</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canEdit && (
                          <div className="flex justify-end gap-1">
                            {!b.isDefault && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setDefaultBankAccount(b.id)}
                                title="Set as Default Bank Account"
                              >
                                <Star className="h-3.5 w-3.5 text-amber-500" /> Set Default
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => openEditBank(b)} title="Edit Bank Account">
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={b.isDefault && b.status === 'Active'}
                              onClick={() => toggleBankAccountStatus(b.id)}
                              title={b.status === 'Active' ? 'Deactivate' : 'Activate'}
                            >
                              <Power className={`h-3.5 w-3.5 ${b.status === 'Active' ? 'text-red-600' : 'text-emerald-600'}`} />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {bankEditorOpen && (
            <Card className="border-blue-200">
              <CardHeader>
                <CardTitle>{editingBank ? `Edit Bank Account — ${editingBank.accountName}` : 'Add New Bank Account'}</CardTitle>
                <CardDescription>Enter bank details to make this account selectable in invoices and payment records</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={saveBank} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">Account Name *</label>
                      <Input
                        value={bankForm.accountName}
                        onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
                        placeholder="e.g., Fredna Implant Escrow A/C"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">Bank Name *</label>
                      <Input
                        value={bankForm.bankName}
                        onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                        placeholder="e.g., HDFC Bank Ltd."
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">Account Type</label>
                      <Select
                        value={bankForm.accountType}
                        onChange={(e) => setBankForm({ ...bankForm, accountType: e.target.value as BankAccount['accountType'] })}
                      >
                        <option value="Current">Current</option>
                        <option value="Collection">Collection</option>
                        <option value="Savings">Savings</option>
                        <option value="OD / CC">OD / CC</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">Account Number *</label>
                      <Input
                        value={bankForm.accountNumber}
                        onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">IFSC Code *</label>
                      <Input
                        value={bankForm.ifscCode}
                        onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">Branch Name *</label>
                      <Input
                        value={bankForm.branchName}
                        onChange={(e) => setBankForm({ ...bankForm, branchName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">UPI ID (Optional)</label>
                      <Input
                        value={bankForm.upiId || ''}
                        onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                        placeholder="e.g., fredna@hdfcbank"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">Status</label>
                      <Select
                        value={bankForm.status}
                        onChange={(e) => setBankForm({ ...bankForm, status: e.target.value as 'Active' | 'Inactive' })}
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </Select>
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={bankForm.isDefault}
                          onChange={(e) => setBankForm({ ...bankForm, isDefault: e.target.checked })}
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        Set as Default Invoice Bank Account
                      </label>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setBankEditorOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">{editingBank ? 'Update Bank Account' : 'Save Bank Account'}</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          {tab === 'company' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Organization Profile</CardTitle>
                  <CardDescription>Displayed on A4 tax invoices, credit/debit notes, and reports</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">Company Legal Name</label>
                    <Input value={form.companyName} disabled={!canEdit} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Tagline</label>
                    <Input value={form.tagline} disabled={!canEdit} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Primary Branch</label>
                    <Input value={form.branchName} disabled={!canEdit} onChange={(e) => setForm({ ...form, branchName: e.target.value })} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">Registered Address</label>
                    <Input value={form.address} disabled={!canEdit} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">City</label>
                    <Input value={form.city} disabled={!canEdit} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">State & Code</label>
                    <div className="flex gap-2">
                      <Input value={form.state} disabled={!canEdit} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                      <Input value={form.stateCode} disabled={!canEdit} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} className="w-20" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Phone</label>
                    <Input value={form.phone} disabled={!canEdit} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Email</label>
                    <Input value={form.email} disabled={!canEdit} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex-row items-center justify-between">
                  <div>
                    <CardTitle>Primary Invoice Bank Snapshot</CardTitle>
                    <CardDescription>Synced automatically with your default account in Bank Accounts</CardDescription>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => setTab('banks')}>
                    Manage Banks
                  </Button>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">Default Bank Name</label>
                    <Input value={form.bankName} disabled={!canEdit} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Account Number</label>
                    <Input value={form.bankAccountNo} disabled={!canEdit} onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">IFSC Code</label>
                    <Input value={form.ifscCode} disabled={!canEdit} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">Branch</label>
                    <Input value={form.bankBranch} disabled={!canEdit} onChange={(e) => setForm({ ...form, bankBranch: e.target.value })} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">UPI ID</label>
                    <Input value={form.upiId} disabled={!canEdit} onChange={(e) => setForm({ ...form, upiId: e.target.value })} />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {tab === 'tax' && (
            <Card>
              <CardHeader>
                <CardTitle>GST & Statutory Registration</CardTitle>
                <CardDescription>Drives CGST+SGST (intra-state) vs IGST (inter-state) and Tally ledger exports</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">GSTIN</label>
                  <Input value={form.gstin} disabled={!canEdit} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">PAN</label>
                  <Input value={form.pan} disabled={!canEdit} onChange={(e) => setForm({ ...form, pan: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Drug / Medical Device License</label>
                  <Input value={form.drugLicenseNo} disabled={!canEdit} onChange={(e) => setForm({ ...form, drugLicenseNo: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Default GST Slab (%)</label>
                  <Select
                    value={String(form.defaultGstRate)}
                    disabled={!canEdit}
                    onChange={(e) => setForm({ ...form, defaultGstRate: Number(e.target.value) as GSTRate })}
                  >
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Financial Year Start</label>
                  <Input type="date" value={form.financialYearStart} disabled={!canEdit} onChange={(e) => setForm({ ...form, financialYearStart: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Financial Year End</label>
                  <Input type="date" value={form.financialYearEnd} disabled={!canEdit} onChange={(e) => setForm({ ...form, financialYearEnd: e.target.value })} />
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'invoice' && (
            <Card>
              <CardHeader>
                <CardTitle>Invoice & Order Workflow Configuration</CardTitle>
                <CardDescription>Control invoice bank selection, terms, and order approval lock behavior</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Active Invoice Settlement Bank</label>
                    <Select
                      value={defaultBank?.id || ''}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setDefaultBankAccount(e.target.value)
                        const chosen = state.bankAccounts.find((b) => b.id === e.target.value)
                        if (chosen) {
                          setForm({
                            ...form,
                            bankName: chosen.bankName,
                            bankAccountNo: chosen.accountNumber,
                            ifscCode: chosen.ifscCode,
                            bankBranch: chosen.branchName,
                            upiId: chosen.upiId || form.upiId,
                          })
                        }
                      }}
                    >
                      {state.bankAccounts
                        .filter((b) => b.status === 'Active')
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.accountName} ({b.bankName})
                          </option>
                        ))}
                    </Select>
                  </div>

                  <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={form.requireApprovalBeforeInvoice}
                      disabled={!canEdit}
                      onChange={(e) => setForm({ ...form, requireApprovalBeforeInvoice: e.target.checked })}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <div>
                      <div className="font-semibold text-slate-900">Require Approval Before Invoicing</div>
                      <div className="text-slate-500">Enforces Draft → Approved → Invoiced workflow.</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={form.auditTrailEnabled}
                      disabled={!canEdit}
                      onChange={(e) => setForm({ ...form, auditTrailEnabled: e.target.checked })}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <div>
                      <div className="font-semibold text-slate-900">Enable System Audit Trail</div>
                      <div className="text-slate-500">Tracks approvals, invoicing, edits, and imports.</div>
                    </div>
                  </label>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Default Invoice Terms & Conditions (Printed on A4 PDF)</label>
                  <textarea
                    rows={4}
                    disabled={!canEdit}
                    value={form.defaultTerms}
                    onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
                    className="w-full rounded-md border border-slate-300 p-2.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'numbering' && (
            <Card>
              <CardHeader>
                <CardTitle>Document Numbering Prefixes</CardTitle>
                <CardDescription>Auto-incremented 4-digit series used across all ERP modules (ORD-0001, SG-0001, INV-0001)</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Order Prefix</label>
                  <Input value={form.orderPrefix} disabled={!canEdit} onChange={(e) => setForm({ ...form, orderPrefix: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Surgical Guide</label>
                  <Input value={form.surgicalGuidePrefix} disabled={!canEdit} onChange={(e) => setForm({ ...form, surgicalGuidePrefix: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Invoice Prefix</label>
                  <Input value={form.invoicePrefix} disabled={!canEdit} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Purchase Prefix</label>
                  <Input value={form.purchasePrefix} disabled={!canEdit} onChange={(e) => setForm({ ...form, purchasePrefix: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Credit Note</label>
                  <Input value={form.creditNotePrefix} disabled={!canEdit} onChange={(e) => setForm({ ...form, creditNotePrefix: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Debit Note</label>
                  <Input value={form.debitNotePrefix} disabled={!canEdit} onChange={(e) => setForm({ ...form, debitNotePrefix: e.target.value })} />
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'preferences' && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-navy-900" /> Product & Import/Export Preferences
                </CardTitle>
                <CardDescription>Control default units, stock behavior, and Excel import validation behavior</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">Default Unit of Measurement (UOM)</label>
                  <Select
                    value={form.defaultUom}
                    disabled={!canEdit}
                    onChange={(e) => setForm({ ...form, defaultUom: e.target.value as UnitOfMeasurement })}
                  >
                    {(['PCS', 'BOX', 'SET', 'KIT', 'PACK', 'ML', 'GM', 'TUBE'] as UnitOfMeasurement[]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </Select>
                </div>

                <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={form.allowNegativeStock}
                    disabled={!canEdit}
                    onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">Allow Negative Stock</div>
                    <div className="text-slate-500">Permit invoice/debit deductions even when available stock reaches zero.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={form.autoDownloadImportErrors}
                    disabled={!canEdit}
                    onChange={(e) => setForm({ ...form, autoDownloadImportErrors: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">Save Import Error Reports to Downloads</div>
                    <div className="text-slate-500">Automatically archive failed Excel import rows in Downloads & Import Feeds.</div>
                  </div>
                </label>
              </CardContent>
            </Card>
          )}
        </form>
      )}
    </div>
  )
}
