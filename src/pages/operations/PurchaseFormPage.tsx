import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useERP } from '@/store/ERPContext'
import { calculateDocumentTotals, calculateLineItem } from '@/lib/erp-engine'
import { addDaysISO, formatINR, toISODate } from '@/lib/formatters'
import type { LineItemBase } from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import { Input, Select } from '@/components/ui/input'

export function PurchaseFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, createPurchaseInvoice, updatePurchaseInvoice, notify } = useERP()

  const editing = id ? state.purchaseInvoices.find((p) => p.id === id) : undefined
  const isEdit = Boolean(editing)

  const [vendorId, setVendorId] = useState(editing?.supplierId || state.suppliers[0]?.id || '')
  const [supInvNo, setSupInvNo] = useState(
    editing?.supplierInvoiceNumber || `VND-INV-${Date.now().toString().slice(-4)}`
  )
  const [billDate, setBillDate] = useState(editing?.billDate || toISODate())
  const [items, setItems] = useState<LineItemBase[]>(() => {
    if (editing) return editing.items
    const s = state.suppliers[0]
    const p = state.products[0]
    return s && p
      ? [calculateLineItem({ id: `PUR-L-${Date.now()}`, product: p, qty: 10, rate: p.purchasePrice }, state.companySettings.stateCode, s.stateCode)]
      : []
  })

  useEffect(() => {
    if (editing) {
      setVendorId(editing.supplierId)
      setSupInvNo(editing.supplierInvoiceNumber)
      setBillDate(editing.billDate)
      setItems(editing.items)
    }
  }, [editing])

  const vendorMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])
  const selectedVendor = vendorMap.get(vendorId)
  const totals = useMemo(() => calculateDocumentTotals(items), [items])

  if (id && !editing) {
    return (
      <div className="p-6 text-sm text-slate-600">
        Purchase bill not found.{' '}
        <button type="button" onClick={() => navigate('/purchases')} className="text-blue-600 underline">
          Back to Purchases
        </button>
      </div>
    )
  }

  const handleVendorChange = (sid: string) => {
    setVendorId(sid)
    const v = vendorMap.get(sid)
    if (!v) return
    setItems((prev) =>
      prev.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: it.discountPercent },
          state.companySettings.stateCode,
          v.stateCode
        )
      })
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!vendorId || !supInvNo.trim() || items.length === 0) {
      notify('Incomplete Purchase', 'Select a vendor, enter supplier invoice #, and add products.', 'error')
      return
    }
    if (editing) {
      updatePurchaseInvoice(editing.id, {
        supplierId: vendorId,
        supplierInvoiceNumber: supInvNo.trim(),
        billDate,
        dueDate: editing.dueDate || addDaysISO(billDate, 30),
        items,
      })
    } else {
      createPurchaseInvoice({
        supplierId: vendorId,
        supplierInvoiceNumber: supInvNo.trim(),
        billDate,
        dueDate: addDaysISO(billDate, 30),
        items,
      })
    }
    navigate('/purchases')
  }

  return (
    <FormPageLayout
      sectionLabel="Operations"
      backLabel="Purchases"
      backPath="/purchases"
      title={isEdit ? `Edit Purchase — ${editing?.billNumber}` : 'New Purchase Entry'}
      subtitle="Purchased quantities automatically increase product stock and create a Stock Movement record."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save & Adjust Net Stock' : 'Save Purchase & Increase Stock'}
    >
      <FormSectionCard title="Vendor & Bill Information" description="Select supplier and enter vendor invoice reference">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Vendor" required />
            <Select value={vendorId} onChange={(e) => handleVendorChange(e.target.value)}>
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code}) — {s.state}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Supplier Invoice #" required />
            <Input value={supInvNo} onChange={(e) => setSupInvNo(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Bill Date" required />
            <Input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} required />
          </div>
        </div>
      </FormSectionCard>

      <FormSectionCard title="Purchased Items" description="Enter purchased products, quantities, and purchase rates">
        <LineItemsEditor
          items={items}
          onChange={setItems}
          products={state.products}
          companyStateCode={state.companySettings.stateCode}
          partyStateCode={selectedVendor?.stateCode || state.companySettings.stateCode}
          usePurchasePrice
        />
        <div className="mt-4 flex flex-wrap items-center justify-end gap-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div>Taxable: <strong>{formatINR(totals.taxableAmount)}</strong></div>
          <div>GST: <strong>{formatINR(totals.cgstTotal + totals.sgstTotal + totals.igstTotal)}</strong></div>
          <div className="text-sm font-bold text-navy-900">Purchase Total: {formatINR(totals.grandTotal)}</div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}
