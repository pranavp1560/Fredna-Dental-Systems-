import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Minus, PackagePlus, Plus, Search, Trash2 } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateDocumentTotals, calculateLineItem } from '@/lib/erp-engine'
import { addDaysISO, formatINR, toISODate } from '@/lib/formatters'
import type { LineItemBase, Product } from '@/types/erp'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

export function SalesmanNewOrderPage() {
  const {
    state,
    activeUser,
    getScopedSalesmanCustomers,
    getScopedSalesmanOrders,
    createSalesOrder,
    updateSalesOrder,
    notify,
  } = useERP()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const editId = searchParams.get('edit')
  const preCustomer = searchParams.get('customer')

  const assignedCustomers = getScopedSalesmanCustomers()
  const myOrders = getScopedSalesmanOrders()
  const editingOrder = editId ? myOrders.find((o) => o.id === editId && o.status === 'Draft') : undefined

  const canDiscount = Boolean(activeUser?.canApplyDiscount ?? false)

  const [customerId, setCustomerId] = useState(
    editingOrder?.customerId ||
      (preCustomer && assignedCustomers.some((c) => c.id === preCustomer) ? preCustomer : assignedCustomers[0]?.id || '')
  )
  const [orderDate, setOrderDate] = useState(editingOrder?.orderDate || toISODate())
  const [remarks, setRemarks] = useState(editingOrder?.notes || '')
  const [includeGst, setIncludeGst] = useState<boolean>(
    editingOrder
      ? Boolean(editingOrder.includeGst ?? (editingOrder.cgstTotal + editingOrder.sgstTotal + editingOrder.igstTotal > 0))
      : false
  )
  const [items, setItems] = useState<LineItemBase[]>(editingOrder?.items || [])

  const [productSearch, setProductSearch] = useState('')
  const [pickerOpen, setPickerOpen] = useState(!editingOrder)

  useEffect(() => {
    if (editingOrder) {
      setCustomerId(editingOrder.customerId)
      setOrderDate(editingOrder.orderDate)
      setRemarks(editingOrder.notes || '')
      setIncludeGst(
        Boolean(editingOrder.includeGst ?? (editingOrder.cgstTotal + editingOrder.sgstTotal + editingOrder.igstTotal > 0))
      )
      setItems(editingOrder.items)
    }
  }, [editingOrder])

  const selectedCustomer = assignedCustomers.find((c) => c.id === customerId)
  const totals = useMemo(() => calculateDocumentTotals(items), [items])

  const availableProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    const active = state.products.filter((p) => p.status === 'Active')
    if (!q) return active
    return active.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    )
  }, [state.products, productSearch])

  const handleToggleGst = (checked: boolean) => {
    setIncludeGst(checked)
    if (!selectedCustomer) return
    setItems((prev) =>
      prev.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: canDiscount ? it.discountPercent : 0, includeGst: checked },
          state.companySettings.stateCode,
          selectedCustomer.stateCode
        )
      })
    )
  }

  const handleCustomerChange = (cid: string) => {
    setCustomerId(cid)
    const c = assignedCustomers.find((x) => x.id === cid)
    if (!c) return
    setItems((prev) =>
      prev.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: canDiscount ? it.discountPercent : 0, includeGst },
          state.companySettings.stateCode,
          c.stateCode
        )
      })
    )
  }

  const addProductToOrder = (product: Product) => {
    if (!selectedCustomer) {
      notify('Select Customer', 'Please select an assigned customer first.', 'warning')
      return
    }
    setItems((prev) => {
      const existing = prev.find((it) => it.productId === product.id)
      if (existing) {
        return prev.map((it) =>
          it.productId === product.id
            ? calculateLineItem(
                { id: it.id, product, qty: it.qty + 1, rate: it.rate, discountPercent: canDiscount ? it.discountPercent : 0, includeGst },
                state.companySettings.stateCode,
                selectedCustomer.stateCode
              )
            : it
        )
      }
      return [
        ...prev,
        calculateLineItem(
          { id: `SM-${Date.now()}-${product.id}`, product, qty: 1, rate: product.sellingPrice, discountPercent: 0, includeGst },
          state.companySettings.stateCode,
          selectedCustomer.stateCode
        ),
      ]
    })
  }

  const updateLineQty = (lineId: string, nextQty: number) => {
    if (!selectedCustomer) return
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((it) => it.id !== lineId))
      return
    }
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== lineId) return it
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: nextQty, rate: it.rate, discountPercent: canDiscount ? it.discountPercent : 0, includeGst },
          state.companySettings.stateCode,
          selectedCustomer.stateCode
        )
      })
    )
  }

  const updateLineDiscount = (lineId: string, nextDisc: number) => {
    if (!selectedCustomer || !canDiscount) return
    const clamped = Math.max(0, Math.min(50, nextDisc || 0))
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== lineId) return it
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          { id: it.id, product: prod, qty: it.qty, rate: it.rate, discountPercent: clamped, includeGst },
          state.companySettings.stateCode,
          selectedCustomer.stateCode
        )
      })
    )
  }

  const submitOrder = (mode: 'draft' | 'submit') => {
    if (!customerId || !selectedCustomer) {
      notify('Select Customer', 'Choose an assigned customer.', 'error')
      return
    }
    if (items.length === 0) {
      notify('Empty Order', 'Add at least one dental product to the order.', 'error')
      return
    }
    const cleanNotes = remarks.trim() || (mode === 'submit' ? 'Submitted from Salesman App' : 'Saved as Draft from Salesman App')

    if (editingOrder) {
      const res = updateSalesOrder(editingOrder.id, {
        customerId,
        orderDate,
        expectedDeliveryDate: addDaysISO(orderDate, 3),
        salesperson: activeUser?.name || editingOrder.salesperson,
        items,
        includeGst,
        notes: cleanNotes,
      })
      if (res.ok) navigate('/salesman/orders')
      return
    }

    const created = createSalesOrder({
      customerId,
      orderDate,
      expectedDeliveryDate: addDaysISO(orderDate, 3),
      salesperson: activeUser?.name || 'Salesman',
      items,
      includeGst,
      status: 'Draft',
      notes: cleanNotes,
    })
    if (created) {
      navigate('/salesman/orders')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <Badge variant="blue">{editingOrder ? `Editing ${editingOrder.orderNumber}` : 'New Draft Order'}</Badge>
      </div>

      {/* Customer & Date Card */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <h1 className="text-base font-bold text-slate-900">
          {editingOrder ? `Edit Draft — ${editingOrder.orderNumber}` : 'Create New Order'}
        </h1>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700">Customer *</label>
          <Select
            value={customerId}
            onChange={(e) => handleCustomerChange(e.target.value)}
            className="h-11 rounded-xl text-sm"
          >
            {assignedCustomers.length === 0 ? (
              <option value="">No assigned customers available</option>
            ) : (
              assignedCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) — {c.city}
                </option>
              ))
            )}
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700">Order Date</label>
          <Input
            type="date"
            value={orderDate}
            onChange={(e) => setOrderDate(e.target.value)}
            className="h-11 rounded-xl text-sm"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div>
            <label htmlFor="salesman-include-gst" className="text-xs font-semibold text-slate-800 cursor-pointer">
              Include GST
            </label>
            <p className="text-[11px] text-slate-500">
              {includeGst ? 'GST will be calculated on this order' : 'Off by default — excludes GST'}
            </p>
          </div>
          <Switch id="salesman-include-gst" checked={includeGst} onCheckedChange={handleToggleGst} />
        </div>
      </div>

      {/* Add Products Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Add Products</h2>
            <p className="text-[11px] text-slate-500">Tap + Add to include items in this order</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-lg text-xs"
            onClick={() => setPickerOpen((o) => !o)}
          >
            <PackagePlus className="h-3.5 w-3.5" /> {pickerOpen ? 'Hide Catalog' : 'Browse Catalog'}
          </Button>
        </div>

        {pickerOpen && (
          <div className="mt-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search implant, abutment, graft or SKU..."
                className="h-10 rounded-xl pl-9 text-xs"
              />
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {availableProducts.map((p) => {
                const inCart = items.find((i) => i.productId === p.id)
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">{p.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-mono text-blue-700">{p.sku}</span>
                        <span>• {formatINR(p.sellingPrice)}/{p.uom}</span>
                        <span>• Stock: {p.currentStock}</span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => addProductToOrder(p)}
                      className="h-8 shrink-0 rounded-lg bg-blue-600 px-3 text-xs hover:bg-blue-700"
                    >
                      {inCart ? `+1 (${inCart.qty})` : '+ Add'}
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected Line Items */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Order Items ({items.length})</h2>
          {items.length > 0 && (
            <span className="text-xs font-semibold text-blue-700">Total: {formatINR(totals.grandTotal)}</span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
            No products added yet. Search and tap + Add above.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((it) => (
              <div key={it.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">{it.productName}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {it.sku} • Rate: {formatINR(it.rate)} • GST {it.gstRate}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateLineQty(it.id, 0)}
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                    title="Remove product"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  {/* Touch-friendly stepper */}
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => updateLineQty(it.id, it.qty - 1)}
                      className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) => updateLineQty(it.id, Math.max(1, Number(e.target.value) || 1))}
                      className="h-8 w-12 border-x border-slate-200 text-center text-xs font-bold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateLineQty(it.id, it.qty + 1)}
                      className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {canDiscount && (
                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-slate-500">Disc %</span>
                      <Input
                        type="number"
                        min={0}
                        max={50}
                        value={it.discountPercent}
                        onChange={(e) => updateLineDiscount(it.id, Number(e.target.value))}
                        className="h-8 w-16 rounded-lg text-center text-xs"
                      />
                    </div>
                  )}

                  <div className="ml-auto text-right">
                    <div className="text-[10px] text-slate-400">Line Total</div>
                    <div className="text-sm font-bold text-navy-900 tabular-nums">{formatINR(it.totalAmount)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Remarks & Summary */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700">Order Remarks</label>
          <Textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Delivery schedule, clinic instructions, or special notes..."
            className="rounded-xl text-xs"
          />
        </div>

        <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Taxable Value</span>
            <span className="tabular-nums">{formatINR(totals.taxableAmount)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>GST Total</span>
            <span className="tabular-nums">{formatINR(totals.cgstTotal + totals.sgstTotal + totals.igstTotal)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-navy-900">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Submitted orders enter the shared Fredna ERP in <strong>Draft</strong> status for manager approval and GST invoicing.
        </p>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => submitOrder('draft')}
            className="h-11 rounded-xl text-xs font-semibold"
            disabled={items.length === 0}
          >
            Save as Draft
          </Button>
          <Button
            type="button"
            onClick={() => submitOrder('submit')}
            className="h-11 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            disabled={items.length === 0}
          >
            {editingOrder ? 'Update Draft Order' : 'Submit Order'}
          </Button>
        </div>
      </div>
    </div>
  )
}
