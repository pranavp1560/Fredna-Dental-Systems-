import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useERP } from '@/store/ERPContext'
import { calculateDocumentTotals, calculateGST, calculateLineItem, round2 } from '@/lib/erp-engine'
import { formatINR, toISODate } from '@/lib/formatters'
import type { DebitNote, GSTRate, LineItemBase } from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import { Input, Select } from '@/components/ui/input'

export function DebitNoteFormPage() {
  const navigate = useNavigate()
  const { state, createDebitNote, notify } = useERP()

  const [date, setDate] = useState(toISODate())
  const [vendorId, setVendorId] = useState(state.suppliers[0]?.id || '')
  const [purchaseInvoiceId, setPurchaseInvoiceId] = useState('')
  const [noteKind, setNoteKind] = useState<DebitNote['noteKind']>('Goods Return')
  const [reason, setReason] = useState('')
  const [finAmount, setFinAmount] = useState(1800)
  const [finGstRate, setFinGstRate] = useState<GSTRate>(12)
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const s = state.suppliers[0]
    const p = state.products[0]
    return s && p
      ? [calculateLineItem({ id: `DNL-${Date.now()}`, product: p, qty: 2, rate: p.purchasePrice }, state.companySettings.stateCode, s.stateCode)]
      : []
  })

  const vendorMap = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers])
  const selectedVendor = vendorMap.get(vendorId)
  const goodsTotals = useMemo(() => calculateDocumentTotals(items), [items])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedVendor || !reason.trim()) {
      notify('Missing Details', 'Select a vendor and enter a Debit Note reason.', 'error')
      return
    }
    const linkedPur = state.purchaseInvoices.find((p) => p.id === purchaseInvoiceId)

    if (noteKind === 'Goods Return') {
      if (items.length === 0) {
        notify('Add Products', 'Goods Return requires at least one product line.', 'error')
        return
      }
      createDebitNote({
        date,
        vendorId,
        purchaseInvoiceId: linkedPur?.id,
        purchaseBillNumber: linkedPur?.billNumber,
        noteKind: 'Goods Return',
        affectsInventory: true,
        items,
        taxableAmount: goodsTotals.taxableAmount,
        cgstTotal: goodsTotals.cgstTotal,
        sgstTotal: goodsTotals.sgstTotal,
        igstTotal: goodsTotals.igstTotal,
        totalAmount: goodsTotals.grandTotal,
        reason: reason.trim(),
      })
    } else {
      if (!(finAmount > 0)) {
        notify('Invalid Amount', 'Enter a positive adjustment amount.', 'error')
        return
      }
      const gst = calculateGST(finAmount, finGstRate, state.companySettings.stateCode, selectedVendor.stateCode)
      createDebitNote({
        date,
        vendorId,
        purchaseInvoiceId: linkedPur?.id,
        purchaseBillNumber: linkedPur?.billNumber,
        noteKind: 'Financial Adjustment',
        affectsInventory: false,
        taxableAmount: round2(finAmount),
        cgstTotal: gst.cgst,
        sgstTotal: gst.sgst,
        igstTotal: gst.igst,
        totalAmount: Math.round(finAmount + gst.totalTax),
        reason: reason.trim(),
      })
    }
    navigate('/debit-notes')
  }

  return (
    <FormPageLayout
      sectionLabel="Operations"
      backLabel="Debit Note"
      backPath="/debit-notes"
      title="New Debit Note"
      subtitle="Goods Return to Vendor reduces product stock automatically; Financial Adjustment keeps inventory unchanged."
      onSubmit={handleSubmit}
      submitLabel="Issue Debit Note"
    >
      <FormSectionCard title="Debit Note Header" description="Specify vendor, note category, linked purchase bill, and reason">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Date" required />
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Vendor" required />
            <Select
              value={vendorId}
              onChange={(e) => {
                const nextId = e.target.value
                setVendorId(nextId)
                const nextVendor = vendorMap.get(nextId)
                if (nextVendor) {
                  setItems((prev) =>
                    prev.map((it) => {
                      const prod = state.products.find((p) => p.id === it.productId)
                      return prod
                        ? calculateLineItem(
                            { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: it.discountPercent },
                            state.companySettings.stateCode,
                            nextVendor.stateCode
                          )
                        : it
                    })
                  )
                }
              }}
            >
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Debit Note Type" required />
            <Select value={noteKind} onChange={(e) => setNoteKind(e.target.value as DebitNote['noteKind'])}>
              <option value="Goods Return">Goods Return to Vendor (Reduces Stock)</option>
              <option value="Financial Adjustment">Financial Adjustment (No Stock Impact)</option>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Linked Purchase Bill (Optional)" />
            <Select value={purchaseInvoiceId} onChange={(e) => setPurchaseInvoiceId(e.target.value)}>
              <option value="">-- General Vendor Adjustment --</option>
              {state.purchaseInvoices
                .filter((p) => p.supplierId === vendorId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.billNumber} ({formatINR(p.grandTotal)})
                  </option>
                ))}
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Reason" required />
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Damaged carton returned / Purchase price difference claim"
              required
            />
          </div>
        </div>
      </FormSectionCard>

      {noteKind === 'Goods Return' ? (
        <FormSectionCard title="Returned Products to Vendor" description="Returned quantities deduct from available stock and log a Stock Movement entry">
          <LineItemsEditor
            items={items}
            onChange={setItems}
            products={state.products}
            companyStateCode={state.companySettings.stateCode}
            partyStateCode={selectedVendor?.stateCode || state.companySettings.stateCode}
            usePurchasePrice
          />
          <div className="mt-4 flex justify-end text-sm font-bold text-navy-900">
            Debit Note Total: {formatINR(goodsTotals.grandTotal)}
          </div>
        </FormSectionCard>
      ) : (
        <FormSectionCard title="Financial Adjustment Amount" description="Updates vendor ledger only without touching inventory">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <FieldLabel label="Taxable Adjustment Amount (INR)" required />
              <Input type="number" min={1} value={finAmount} onChange={(e) => setFinAmount(Number(e.target.value))} required />
            </div>
            <div className="space-y-1">
              <FieldLabel label="GST Slab (%)" />
              <Select value={String(finGstRate)} onChange={(e) => setFinGstRate(Number(e.target.value) as GSTRate)}>
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
              </Select>
            </div>
          </div>
        </FormSectionCard>
      )}
    </FormPageLayout>
  )
}
