import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useERP } from '@/store/ERPContext'
import { calculateDocumentTotals, calculateGST, calculateLineItem, round2 } from '@/lib/erp-engine'
import { formatINR, toISODate } from '@/lib/formatters'
import type { CreditNote, GSTRate, LineItemBase } from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import { Input, Select } from '@/components/ui/input'

export function CreditNoteFormPage() {
  const navigate = useNavigate()
  const { state, createCreditNote, notify } = useERP()

  const [date, setDate] = useState(toISODate())
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [invoiceId, setInvoiceId] = useState('')
  const [noteKind, setNoteKind] = useState<CreditNote['noteKind']>('Goods Return')
  const [reason, setReason] = useState('')
  const [finAmount, setFinAmount] = useState(2500)
  const [finGstRate, setFinGstRate] = useState<GSTRate>(12)
  const [items, setItems] = useState<LineItemBase[]>(() => {
    const c = state.customers[0]
    const p = state.products[0]
    return c && p
      ? [calculateLineItem({ id: `CNL-${Date.now()}`, product: p, qty: 1 }, state.companySettings.stateCode, c.stateCode)]
      : []
  })

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const selectedCustomer = customerMap.get(customerId)
  const goodsTotals = useMemo(() => calculateDocumentTotals(items), [items])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomer || !reason.trim()) {
      notify('Missing Details', 'Select a customer and enter a Credit Note reason.', 'error')
      return
    }
    const linkedInv = state.salesInvoices.find((i) => i.id === invoiceId)

    if (noteKind === 'Goods Return') {
      if (items.length === 0) {
        notify('Add Products', 'Goods Return requires at least one returned product line.', 'error')
        return
      }
      createCreditNote({
        date,
        customerId,
        invoiceId: linkedInv?.id,
        invoiceNumber: linkedInv?.invoiceNumber,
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
      const gst = calculateGST(finAmount, finGstRate, state.companySettings.stateCode, selectedCustomer.stateCode)
      createCreditNote({
        date,
        customerId,
        invoiceId: linkedInv?.id,
        invoiceNumber: linkedInv?.invoiceNumber,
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
    navigate('/credit-notes')
  }

  return (
    <FormPageLayout
      sectionLabel="Operations"
      backLabel="Credit Note"
      backPath="/credit-notes"
      title="New Credit Note"
      subtitle="Goods Return increases product stock automatically; Financial Adjustment updates only customer receivables."
      onSubmit={handleSubmit}
      submitLabel="Issue Credit Note"
    >
      <FormSectionCard title="Credit Note Header" description="Specify customer, note category, reference invoice, and reason">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Date" required />
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Customer" required />
            <Select
              value={customerId}
              onChange={(e) => {
                const nextId = e.target.value
                setCustomerId(nextId)
                const nextCust = customerMap.get(nextId)
                if (nextCust) {
                  setItems((prev) =>
                    prev.map((it) => {
                      const prod = state.products.find((p) => p.id === it.productId)
                      return prod
                        ? calculateLineItem(
                            { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: it.discountPercent },
                            state.companySettings.stateCode,
                            nextCust.stateCode
                          )
                        : it
                    })
                  )
                }
              }}
            >
              {state.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Credit Note Type" required />
            <Select value={noteKind} onChange={(e) => setNoteKind(e.target.value as CreditNote['noteKind'])}>
              <option value="Goods Return">Goods Return (Increases Stock)</option>
              <option value="Financial Adjustment">Financial Adjustment (No Stock Impact)</option>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Linked Invoice (Optional)" />
            <Select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
              <option value="">-- Standalone / General --</option>
              {state.salesInvoices
                .filter((i) => i.customerId === customerId)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoiceNumber} ({formatINR(i.grandTotal)})
                  </option>
                ))}
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Reason" required />
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Sterile implant exchange / Volume rebate credit"
              required
            />
          </div>
        </div>
      </FormSectionCard>

      {noteKind === 'Goods Return' ? (
        <FormSectionCard title="Returned Products" description="Returned quantities increase available stock and log a Stock Movement entry">
          <LineItemsEditor
            items={items}
            onChange={setItems}
            products={state.products}
            companyStateCode={state.companySettings.stateCode}
            partyStateCode={selectedCustomer?.stateCode || state.companySettings.stateCode}
          />
          <div className="mt-4 flex justify-end text-sm font-bold text-navy-900">
            Credit Note Total: {formatINR(goodsTotals.grandTotal)}
          </div>
        </FormSectionCard>
      ) : (
        <FormSectionCard title="Financial Adjustment Amount" description="Updates financial ledger only without touching inventory">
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
