import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Search, ShieldAlert } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateGST, round2 } from '@/lib/erp-engine'
import { addDaysISO, formatINR, toISODate } from '@/lib/formatters'
import type { GSTRate, SurgicalGuideOrder } from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

const CASE_TYPES: SurgicalGuideOrder['caseType'][] = [
  'Single Implant Guide',
  'Multiple Implant Guide',
  'Full Arch Bone-Supported',
  'Sinus / Pterygoid Guide',
  'Tooth-Supported Guide',
]

const ARCH_TYPES: SurgicalGuideOrder['archType'][] = ['Maxilla (Upper)', 'Mandible (Lower)', 'Dual Arch']

export function SurgicalGuideFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, can, createSurgicalGuide, updateSurgicalGuide, notify } = useERP()

  const editingGuide = id ? state.surgicalGuides.find((g) => g.id === id) : undefined
  const isEdit = Boolean(editingGuide)

  const activeProducts = useMemo(
    () => state.surgicalGuideProducts.filter((p) => p.status === 'Active'),
    [state.surgicalGuideProducts]
  )

  const firstProduct = activeProducts[0] || state.surgicalGuideProducts[0]
  const firstCustomer = state.customers[0]

  const [customerSearch, setCustomerSearch] = useState('')
  const [adjustmentReason, setAdjustmentReason] = useState('')

  const [orderDate, setOrderDate] = useState(editingGuide?.orderDate || toISODate())
  const [customerId, setCustomerId] = useState(editingGuide?.customerId || firstCustomer?.id || '')
  const [sgProductId, setSgProductId] = useState(editingGuide?.surgicalGuideProductId || firstProduct?.id || '')
  const [productDescription, setProductDescription] = useState(
    editingGuide?.productDescription || firstProduct?.name || ''
  )
  const [hsnCode, setHsnCode] = useState(editingGuide?.hsnCode || firstProduct?.hsnCode || '90211000')
  const [amount, setAmount] = useState<number>(editingGuide?.amount ?? firstProduct?.defaultAmount ?? 5500)
  const [courierCharges, setCourierCharges] = useState<number>(editingGuide?.courierCharges ?? 250)
  const [gstRate, setGstRate] = useState<GSTRate>(editingGuide?.gstRate ?? firstProduct?.gstRate ?? 12)
  const [includeGst, setIncludeGst] = useState<boolean>(
    editingGuide
      ? Boolean(editingGuide.includeGst ?? (editingGuide.cgstTotal + editingGuide.sgstTotal + editingGuide.igstTotal > 0))
      : false
  )

  // Clinical / Supplementary details
  const [expectedDate, setExpectedDate] = useState(editingGuide?.expectedDate || addDaysISO(toISODate(), 4))
  const [patientName, setPatientName] = useState(editingGuide?.patientName || '')
  const [doctorName, setDoctorName] = useState(editingGuide?.doctorName || firstCustomer?.contactPerson || '')
  const [caseType, setCaseType] = useState<SurgicalGuideOrder['caseType']>(
    editingGuide?.caseType || 'Single Implant Guide'
  )
  const [archType, setArchType] = useState<SurgicalGuideOrder['archType']>(editingGuide?.archType || 'Maxilla (Upper)')
  const [implantSystem, setImplantSystem] = useState(editingGuide?.implantSystem || 'FDS Tapered Hex')
  const [teethCount, setTeethCount] = useState<number>(editingGuide?.teethCount ?? 1)
  const [scanReference, setScanReference] = useState(
    editingGuide?.scanReference || `CBCT-STL-${Date.now().toString().slice(-4)}`
  )
  const [notes, setNotes] = useState(editingGuide?.notes || '')

  useEffect(() => {
    if (editingGuide) {
      setOrderDate(editingGuide.orderDate)
      setCustomerId(editingGuide.customerId)
      setSgProductId(editingGuide.surgicalGuideProductId || '')
      setProductDescription(editingGuide.productDescription || '')
      setHsnCode(editingGuide.hsnCode || '90211000')
      setAmount(editingGuide.amount)
      setCourierCharges(editingGuide.courierCharges || 0)
      setGstRate(editingGuide.gstRate)
      setIncludeGst(
        Boolean(editingGuide.includeGst ?? (editingGuide.cgstTotal + editingGuide.sgstTotal + editingGuide.igstTotal > 0))
      )
      setExpectedDate(editingGuide.expectedDate)
      setPatientName(editingGuide.patientName)
      setDoctorName(editingGuide.doctorName)
      setCaseType(editingGuide.caseType)
      setArchType(editingGuide.archType)
      setImplantSystem(editingGuide.implantSystem)
      setTeethCount(editingGuide.teethCount)
      setScanReference(editingGuide.scanReference)
      setNotes(editingGuide.notes || '')
    }
  }, [editingGuide])

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) return state.customers
    return state.customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.id === customerId
    )
  }, [state.customers, customerSearch, customerId])

  const selectedCustomer = state.customers.find((c) => c.id === customerId)
  const totalAmount = round2((Number(amount) || 0) + (Number(courierCharges) || 0))
  const effectiveGstRate: GSTRate = includeGst ? gstRate : 0
  const gstBreakdown = calculateGST(
    totalAmount,
    effectiveGstRate,
    state.companySettings.stateCode,
    selectedCustomer?.stateCode || state.companySettings.stateCode
  )
  const grandTotal = Math.round(totalAmount + gstBreakdown.totalTax)

  const canEditHsn = can('surgicalGuides', 'edit') || can('surgicalGuides', 'special') || can('surgicalGuides', 'add')

  if (id && !editingGuide) {
    return (
      <div className="p-6 text-sm text-slate-600">
        Surgical Guide record not found.{' '}
        <button type="button" onClick={() => navigate('/surgical-guides')} className="text-blue-600 underline">
          Back to Surgical Guides
        </button>
      </div>
    )
  }

  if (editingGuide && editingGuide.orderStatus === 'Invoiced' && !can('surgicalGuides', 'special')) {
    return (
      <div className="mx-auto mt-8 max-w-lg rounded-lg border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        <div className="font-bold">Invoiced Surgical Guide Locked</div>
        <p className="mt-1">
          {editingGuide.guideNumber} is already invoiced ({editingGuide.invoiceNumber}) and locked for your role.
        </p>
      </div>
    )
  }

  const handleProductSelect = (prodId: string) => {
    setSgProductId(prodId)
    const found = state.surgicalGuideProducts.find((p) => p.id === prodId)
    if (found) {
      setProductDescription(found.name)
      setHsnCode(found.hsnCode)
      setAmount(found.defaultAmount)
      setGstRate(found.gstRate)
    }
  }

  const handleCustomerSelect = (cid: string) => {
    setCustomerId(cid)
    const c = state.customers.find((x) => x.id === cid)
    if (c?.contactPerson && !patientName) setDoctorName(c.contactPerson)
  }

  const saveGuide = (targetStatus: 'Draft' | 'Approved') => {
    if (!orderDate || !customerId || !productDescription.trim() || !hsnCode.trim() || !(Number(amount) > 0)) {
      notify(
        'Missing Required Fields',
        'Date, Customer, Product Description, HSN Code, and a positive Amount are required.',
        'error'
      )
      return
    }
    if (editingGuide?.orderStatus === 'Invoiced' && !adjustmentReason.trim()) {
      notify('Audit Reason Required', 'Enter a reason for adjusting an Invoiced surgical guide.', 'warning')
      return
    }

    const payload = {
      orderDate,
      expectedDate,
      customerId,
      surgicalGuideProductId: sgProductId || undefined,
      productDescription: productDescription.trim(),
      hsnCode: hsnCode.trim(),
      patientName: patientName.trim() || 'Clinical Case',
      doctorName: doctorName.trim() || selectedCustomer?.contactPerson || 'Prescribing Doctor',
      caseType,
      archType,
      implantSystem,
      teethCount: Number(teethCount) || 1,
      scanReference: scanReference.trim() || 'CBCT-STL',
      amount: Number(amount),
      courierCharges: Number(courierCharges) || 0,
      gstRate,
      includeGst,
      notes,
    }

    if (editingGuide) {
      const res = updateSurgicalGuide(
        {
          ...editingGuide,
          ...payload,
        },
        adjustmentReason || undefined
      )
      if (res.ok) navigate('/surgical-guides')
    } else {
      createSurgicalGuide({
        ...payload,
        orderStatus: targetStatus,
      })
      navigate('/surgical-guides')
    }
  }

  return (
    <FormPageLayout
      sectionLabel="Operations"
      backLabel="Surgical Guide"
      backPath="/surgical-guides"
      title={isEdit ? `Edit Surgical Guide — ${editingGuide?.guideNumber}` : 'New Surgical Guide'}
      subtitle="Uses independent SG-0001 numbering and links directly to the Surgical Guide Products master."
      onSubmit={(e) => {
        e.preventDefault()
        saveGuide(can('surgicalGuides', 'approve') ? 'Approved' : 'Draft')
      }}
      onSaveDraft={isEdit ? undefined : () => saveGuide('Draft')}
      draftLabel="Save as Draft"
      submitLabel={isEdit ? 'Save Changes' : 'Save / Submit'}
    >
      {editingGuide?.orderStatus === 'Invoiced' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="font-semibold">Authorized Invoiced Surgical Guide Adjustment ({editingGuide.invoiceNumber})</div>
            <Input
              value={adjustmentReason}
              onChange={(e) => setAdjustmentReason(e.target.value)}
              placeholder="Mandatory audit reason for modifying this invoiced surgical guide..."
              required
            />
          </div>
        </div>
      )}

      {/* Primary Required Surgical Guide Fields */}
      <FormSectionCard
        title="Surgical Guide Billing & Product Selection"
        description="Select date, customer, surgical guide product description, HSN code, service amount, and courier charges"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="1. Date" required />
            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} required />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="2. Select Customer (Search & Pick)" required />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Filter customer..."
                  className="pl-8"
                />
              </div>
              <Select
                value={customerId}
                onChange={(e) => handleCustomerSelect(e.target.value)}
                className="sm:col-span-3"
              >
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code}) — {c.city}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="3. Product Description (Surgical Guide Products Master)" required />
            <Select value={sgProductId} onChange={(e) => handleProductSelect(e.target.value)}>
              <option value="">-- Select Surgical Guide Product --</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code}) — HSN {p.hsnCode}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <FieldLabel label="4. HSN Code" required />
            <Input
              value={hsnCode}
              disabled={!canEditHsn}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="e.g., 90211000"
              required
            />
          </div>

          <div className="space-y-1">
            <FieldLabel label="5. Amount (INR)" required />
            <Input
              type="number"
              min={1}
              step="any"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
            />
          </div>

          <div className="space-y-1">
            <FieldLabel label="6. Courier Charges (INR)" />
            <Input
              type="number"
              min={0}
              step="any"
              value={courierCharges}
              onChange={(e) => setCourierCharges(Number(e.target.value))}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel label="7. Total Amount (Amount + Courier)" />
            <div className="flex h-9 items-center justify-between rounded-md border border-slate-200 bg-slate-100 px-3 text-sm font-bold text-navy-900 tabular-nums">
              <span>{formatINR(totalAmount)}</span>
              <span className="text-[11px] font-normal text-slate-500">
                {includeGst ? `+ ${gstRate}% GST = ${formatINR(grandTotal)}` : `No GST = ${formatINR(grandTotal)}`}
              </span>
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <label htmlFor="sg-include-gst" className="text-xs font-semibold text-slate-800 cursor-pointer">
                Include GST ({gstRate}%)
              </label>
              <p className="text-[11px] text-slate-500">
                {includeGst
                  ? `GST (${formatINR(gstBreakdown.totalTax)}) will be added on surgical guide + courier charges`
                  : 'Off by default — surgical guide & invoice total will exclude GST'}
              </p>
            </div>
            <Switch id="sg-include-gst" checked={includeGst} onCheckedChange={setIncludeGst} />
          </div>
        </div>
      </FormSectionCard>

      {/* Clinical Metadata Section */}
      <FormSectionCard
        title="Clinical Case Reference (Optional)"
        description="Patient, doctor, implant system, and CBCT/STL scan tracking details"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <FieldLabel label="Patient Name" />
            <Input value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Patient name" />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Doctor Name" />
            <Input value={doctorName} onChange={(e) => setDoctorName(e.target.value)} placeholder="Dr. Name" />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Case Type" />
            <Select value={caseType} onChange={(e) => setCaseType(e.target.value as SurgicalGuideOrder['caseType'])}>
              {CASE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Arch" />
            <Select value={archType} onChange={(e) => setArchType(e.target.value as SurgicalGuideOrder['archType'])}>
              {ARCH_TYPES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Implant System" />
            <Input value={implantSystem} onChange={(e) => setImplantSystem(e.target.value)} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Teeth / Sites Count" />
            <Input type="number" min={1} value={teethCount} onChange={(e) => setTeethCount(Number(e.target.value))} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="CBCT / STL Scan Ref" />
            <Input value={scanReference} onChange={(e) => setScanReference(e.target.value)} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Expected Dispatch Date" />
            <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <FieldLabel label="Clinical / Courier Remarks" />
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}
