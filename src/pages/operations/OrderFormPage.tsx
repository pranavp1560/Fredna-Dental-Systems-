import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateDocumentTotals, calculateLineItem } from '@/lib/erp-engine'
import { addDaysISO, formatINR, toISODate } from '@/lib/formatters'
import type { LineItemBase } from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { LineItemsEditor } from '@/components/sales/LineItemsEditor'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

export function OrderFormPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { state, can, createSalesOrder, updateSalesOrder, notify } = useERP()

  const editingOrder = id ? state.salesOrders.find((o) => o.id === id) : undefined
  const isEdit = Boolean(editingOrder)

  const preselectedCustomer = searchParams.get('customer')
  const initialCustomer =
    editingOrder?.customerId ||
    (preselectedCustomer && state.customers.some((c) => c.id === preselectedCustomer)
      ? preselectedCustomer
      : state.customers[0]?.id || '')

  const [customerId, setCustomerId] = useState(initialCustomer)
  const [orderDate, setOrderDate] = useState(editingOrder?.orderDate || toISODate())
  const [expectedDate, setExpectedDate] = useState(editingOrder?.expectedDeliveryDate || addDaysISO(toISODate(), 3))
  const [salesperson, setSalesperson] = useState(
    editingOrder?.salesperson ||
      state.customers.find((c) => c.id === initialCustomer)?.salesperson ||
      'Rohan Deshpande'
  )
  const [notes, setNotes] = useState(editingOrder?.notes || '')
  const [adjustmentReason, setAdjustmentReason] = useState('')
  const [includeGst, setIncludeGst] = useState<boolean>(
    editingOrder ? Boolean(editingOrder.includeGst ?? (editingOrder.cgstTotal + editingOrder.sgstTotal + editingOrder.igstTotal > 0)) : false
  )
  const [items, setItems] = useState<LineItemBase[]>(() => {
    if (editingOrder) return editingOrder.items
    const c = state.customers.find((x) => x.id === initialCustomer)
    const p = state.products[0]
    return c && p
      ? [calculateLineItem({ id: `ORDL-${Date.now()}`, product: p, qty: 1, includeGst: false }, state.companySettings.stateCode, c.stateCode)]
      : []
  })

  useEffect(() => {
    if (editingOrder) {
      setCustomerId(editingOrder.customerId)
      setOrderDate(editingOrder.orderDate)
      setExpectedDate(editingOrder.expectedDeliveryDate)
      setSalesperson(editingOrder.salesperson)
      setNotes(editingOrder.notes || '')
      setIncludeGst(Boolean(editingOrder.includeGst ?? (editingOrder.cgstTotal + editingOrder.sgstTotal + editingOrder.igstTotal > 0)))
      setItems(editingOrder.items)
    }
  }, [editingOrder])

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers])
  const selectedCustomer = customerMap.get(customerId)
  const totals = useMemo(() => calculateDocumentTotals(items), [items])

  if (id && !editingOrder) {
    return (
      <div className="p-6 text-sm text-slate-600">
        Order not found.{' '}
        <button type="button" onClick={() => navigate('/orders')} className="text-blue-600 underline">
          Return to Orders
        </button>
      </div>
    )
  }

  if (editingOrder && editingOrder.status === 'Invoiced' && !can('orders', 'special')) {
    return (
      <div className="mx-auto mt-8 max-w-lg rounded-lg border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        <div className="font-bold">Invoiced Order Locked</div>
        <p className="mt-1">
          Order {editingOrder.orderNumber} has already been invoiced ({editingOrder.invoiceNumber}) and is locked for editing under your role.
        </p>
      </div>
    )
  }

  const recalcItems = (targetStateCode: string, gstEnabled: boolean) => {
    setItems((prev) =>
      prev.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: it.discountPercent, includeGst: gstEnabled },
          state.companySettings.stateCode,
          targetStateCode
        )
      })
    )
  }

  const handleCustomerChange = (cid: string) => {
    setCustomerId(cid)
    const cust = customerMap.get(cid)
    if (cust?.salesperson) setSalesperson(cust.salesperson)
    if (cust) recalcItems(cust.stateCode, includeGst)
  }

  const handleToggleGst = (checked: boolean) => {
    setIncludeGst(checked)
    recalcItems(selectedCustomer?.stateCode || state.companySettings.stateCode, checked)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!customerId || items.length === 0) {
      notify('Incomplete Order', 'Select a customer and add at least one product line item.', 'error')
      return
    }
    if (editingOrder?.status === 'Invoiced' && !adjustmentReason.trim()) {
      notify('Audit Reason Required', 'Enter an adjustment reason when modifying an Invoiced order.', 'warning')
      return
    }

    if (editingOrder) {
      const res = updateSalesOrder(editingOrder.id, {
        customerId,
        orderDate,
        expectedDeliveryDate: expectedDate,
        salesperson,
        items,
        includeGst,
        notes,
        adjustmentReason: adjustmentReason || undefined,
      })
      if (res.ok) navigate('/orders')
    } else {
      createSalesOrder({
        customerId,
        orderDate,
        expectedDeliveryDate: expectedDate,
        salesperson,
        items,
        includeGst,
        notes,
      })
      navigate('/orders')
    }
  }

  return (
    <FormPageLayout
      sectionLabel="Operations"
      backLabel="Orders"
      backPath="/orders"
      title={isEdit ? `Edit Order — ${editingOrder?.orderNumber}` : 'New Sales Order'}
      subtitle={
        isEdit
          ? 'Update order items or schedule. Changes to Invoiced orders update the linked invoice with audit logging.'
          : 'New orders start in Draft status (ORD-0001 series) for approval and subsequent invoicing.'
      }
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Order Changes' : 'Save as Draft Order'}
    >
      {editingOrder?.status === 'Invoiced' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="font-semibold">Authorized Invoiced Order Adjustment ({editingOrder.invoiceNumber})</div>
            <Input
              value={adjustmentReason}
              onChange={(e) => setAdjustmentReason(e.target.value)}
              placeholder="Mandatory audit reason for modifying this invoiced order..."
              required
            />
          </div>
        </div>
      )}

      <FormSectionCard title="Customer & Order Details" description="Select B2B clinic/dealer, order date, and expected dispatch schedule">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Customer" required />
            <Select value={customerId} onChange={(e) => handleCustomerChange(e.target.value)}>
              {state.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) — {c.state}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Order Date" required />
            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Expected Delivery" required />
            <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Salesperson" />
            <Input value={salesperson} onChange={(e) => setSalesperson(e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <FieldLabel label="Order Notes / Dispatch Remarks" />
            <Textarea
              rows={1}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional clinic instructions or batch preference..."
            />
          </div>
        </div>
      </FormSectionCard>

      <FormSectionCard title="Product Line Items" description="Select dental SKUs, quantities, discounts, and verify stock availability">
        <div className="mb-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div>
            <label htmlFor="order-include-gst" className="text-xs font-semibold text-slate-800 cursor-pointer">
              Include GST
            </label>
            <p className="text-[11px] text-slate-500">
              {includeGst ? 'GST will be calculated on line items & invoice' : 'Off by default — order & invoice total will exclude GST'}
            </p>
          </div>
          <Switch id="order-include-gst" checked={includeGst} onCheckedChange={handleToggleGst} />
        </div>
        <LineItemsEditor
          items={items}
          onChange={setItems}
          products={state.products}
          companyStateCode={state.companySettings.stateCode}
          partyStateCode={selectedCustomer?.stateCode || state.companySettings.stateCode}
          includeGst={includeGst}
        />
        <div className="mt-4 flex flex-wrap items-center justify-end gap-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div>
            Taxable: <strong>{formatINR(totals.taxableAmount)}</strong>
          </div>
          <div>
            GST Total: <strong>{formatINR(totals.cgstTotal + totals.sgstTotal + totals.igstTotal)}</strong>
          </div>
          <div className="text-sm font-bold text-navy-900">
            Order Grand Total: {formatINR(totals.grandTotal)}
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}
