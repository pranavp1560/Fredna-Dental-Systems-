import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { calculateDocumentTotals, calculateLineItem } from '@/lib/erp-engine'
import { addDaysISO, formatINR, toISODate } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import type { Customer, LineItemBase, Product } from '@/types/erp'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

type OrderStep = 'customer' | 'products' | 'review'

interface ResolvedProduct {
  product: Product
  groupName: string
  subgroupName: string
}

interface SubgroupBucket {
  name: string
  products: Product[]
}

interface GroupBucket {
  name: string
  totalProducts: number
  subgroups: SubgroupBucket[]
}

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

  const preselectedCustomerId =
    editingOrder?.customerId ||
    (preCustomer && assignedCustomers.some((c) => c.id === preCustomer) ? preCustomer : '')

  const [step, setStep] = useState<OrderStep>(preselectedCustomerId ? 'products' : 'customer')
  const [customerId, setCustomerId] = useState<string>(preselectedCustomerId)
  const [customerSearch, setCustomerSearch] = useState('')

  const [orderDate, setOrderDate] = useState(editingOrder?.orderDate || toISODate())
  const [remarks, setRemarks] = useState(editingOrder?.notes || '')
  const [includeGst, setIncludeGst] = useState<boolean>(
    editingOrder
      ? Boolean(editingOrder.includeGst ?? (editingOrder.cgstTotal + editingOrder.sgstTotal + editingOrder.igstTotal > 0))
      : false
  )
  const [items, setItems] = useState<LineItemBase[]>(editingOrder?.items || [])

  const [productSearch, setProductSearch] = useState('')
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>('ALL')
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (editingOrder) {
      setCustomerId(editingOrder.customerId)
      setOrderDate(editingOrder.orderDate)
      setRemarks(editingOrder.notes || '')
      setIncludeGst(
        Boolean(editingOrder.includeGst ?? (editingOrder.cgstTotal + editingOrder.sgstTotal + editingOrder.igstTotal > 0))
      )
      setItems(editingOrder.items)
      setStep('products')
    }
  }, [editingOrder])

  const selectedCustomer = useMemo(
    () => assignedCustomers.find((c) => c.id === customerId),
    [assignedCustomers, customerId]
  )

  const totals = useMemo(() => calculateDocumentTotals(items), [items])
  const totalQty = useMemo(() => items.reduce((s, it) => s + it.qty, 0), [items])
  const cartByProductId = useMemo(() => new Map(items.map((it) => [it.productId, it])), [items])

  // Customer search filter
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) return assignedCustomers
    return assignedCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    )
  }, [assignedCustomers, customerSearch])

  // Resolve group/subgroup names once
  const groupNameMap = useMemo(() => new Map(state.productGroups.map((g) => [g.id, g.name])), [state.productGroups])
  const subgroupNameMap = useMemo(
    () => new Map(state.productSubgroups.map((s) => [s.id, s.name])),
    [state.productSubgroups]
  )

  const resolvedActiveProducts = useMemo<ResolvedProduct[]>(() => {
    return state.products
      .filter((p) => p.status === 'Active')
      .map((p) => ({
        product: p,
        groupName: (p.productGroupId && groupNameMap.get(p.productGroupId)) || p.category?.trim() || 'Other',
        subgroupName:
          (p.productSubgroupId && subgroupNameMap.get(p.productSubgroupId)) || p.productSubgroup?.trim() || 'General',
      }))
  }, [state.products, groupNameMap, subgroupNameMap])

  // Distinct group list for filter chips
  const groupSummaries = useMemo(() => {
    const map = new Map<string, number>()
    for (const rp of resolvedActiveProducts) {
      map.set(rp.groupName, (map.get(rp.groupName) || 0) + 1)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, count]) => ({ name, count }))
  }, [resolvedActiveProducts])

  // Filtered & grouped products (Group -> Subgroup -> Products)
  const groupedProducts = useMemo<GroupBucket[]>(() => {
    const q = productSearch.trim().toLowerCase()
    const filtered = resolvedActiveProducts.filter(({ product, groupName, subgroupName }) => {
      if (activeGroupFilter !== 'ALL' && groupName !== activeGroupFilter) return false
      if (!q) return true
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        groupName.toLowerCase().includes(q) ||
        subgroupName.toLowerCase().includes(q)
      )
    })

    const gMap = new Map<string, Map<string, Product[]>>()
    for (const { product, groupName, subgroupName } of filtered) {
      let sgMap = gMap.get(groupName)
      if (!sgMap) {
        sgMap = new Map<string, Product[]>()
        gMap.set(groupName, sgMap)
      }
      const list = sgMap.get(subgroupName) || []
      list.push(product)
      sgMap.set(subgroupName, list)
    }

    return Array.from(gMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([groupName, sgMap]) => {
        const subgroups = Array.from(sgMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([sgName, prods]) => ({
            name: sgName,
            products: [...prods].sort((a, b) => a.name.localeCompare(b.name)),
          }))
        return {
          name: groupName,
          totalProducts: subgroups.reduce((s, sg) => s + sg.products.length, 0),
          subgroups,
        }
      })
  }, [resolvedActiveProducts, productSearch, activeGroupFilter])

  const isSearchingOrFiltering = productSearch.trim().length > 0 || activeGroupFilter !== 'ALL'

  const isGroupExpanded = (groupName: string, index: number) => {
    if (isSearchingOrFiltering) return true
    if (groupName in expandedGroups) return expandedGroups[groupName]
    // Open the first group by default so the page feels immediately usable
    return index === 0
  }

  const toggleGroup = (groupName: string, currentExpanded: boolean) => {
    setExpandedGroups((prev) => ({ ...prev, [groupName]: !currentExpanded }))
  }

  const handleSelectCustomer = (customer: Customer) => {
    setCustomerId(customer.id)
    // Recalculate any existing cart items against the newly chosen customer's stateCode
    setItems((prev) =>
      prev.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          {
            id: it.id,
            product: prod,
            qty: it.qty,
            rate: it.rate,
            discountPercent: canDiscount ? it.discountPercent : 0,
            includeGst,
          },
          state.companySettings.stateCode,
          customer.stateCode
        )
      })
    )
    setStep('products')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleToggleGst = (checked: boolean) => {
    setIncludeGst(checked)
    if (!selectedCustomer) return
    setItems((prev) =>
      prev.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          {
            id: it.id,
            product: prod,
            qty: it.qty,
            rate: it.rate,
            discountPercent: canDiscount ? it.discountPercent : 0,
            includeGst: checked,
          },
          state.companySettings.stateCode,
          selectedCustomer.stateCode
        )
      })
    )
  }

  const addProductToOrder = (product: Product) => {
    if (!selectedCustomer) {
      notify('Select Customer', 'Please select a customer first.', 'warning')
      setStep('customer')
      return
    }
    setItems((prev) => {
      const existing = prev.find((it) => it.productId === product.id)
      if (existing) {
        return prev.map((it) =>
          it.productId === product.id
            ? calculateLineItem(
                {
                  id: it.id,
                  product,
                  qty: it.qty + 1,
                  rate: it.rate,
                  discountPercent: canDiscount ? it.discountPercent : 0,
                  includeGst,
                },
                state.companySettings.stateCode,
                selectedCustomer.stateCode
              )
            : it
        )
      }
      return [
        ...prev,
        calculateLineItem(
          {
            id: `SM-${Date.now()}-${product.id}`,
            product,
            qty: 1,
            rate: product.sellingPrice,
            discountPercent: 0,
            includeGst,
          },
          state.companySettings.stateCode,
          selectedCustomer.stateCode
        ),
      ]
    })
  }

  const updateProductQty = (productId: string, nextQty: number) => {
    if (!selectedCustomer) return
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((it) => it.productId !== productId))
      return
    }
    setItems((prev) =>
      prev.map((it) => {
        if (it.productId !== productId) return it
        const prod = state.products.find((p) => p.id === it.productId)
        if (!prod) return it
        return calculateLineItem(
          {
            id: it.id,
            product: prod,
            qty: nextQty,
            rate: it.rate,
            discountPercent: canDiscount ? it.discountPercent : 0,
            includeGst,
          },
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
      setStep('customer')
      return
    }
    if (items.length === 0) {
      notify('Empty Order', 'Add at least one product to the order.', 'error')
      setStep('products')
      return
    }
    const cleanNotes =
      remarks.trim() || (mode === 'submit' ? 'Submitted from Salesman App' : 'Saved as Draft from Salesman App')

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

  // Count how many items in cart belong to a group
  const cartCountByGroup = useMemo(() => {
    const counts = new Map<string, number>()
    for (const it of items) {
      const rp = resolvedActiveProducts.find((r) => r.product.id === it.productId)
      if (!rp) continue
      counts.set(rp.groupName, (counts.get(rp.groupName) || 0) + it.qty)
    }
    return counts
  }, [items, resolvedActiveProducts])

  // Header back handler
  const handleBack = () => {
    if (step === 'review') {
      setStep('products')
      return
    }
    if (step === 'products' && !editingOrder) {
      setStep('customer')
      return
    }
    navigate(-1)
  }

  return (
    <div className={cn('space-y-4', step === 'products' && items.length > 0 && 'pb-20')}>
      {/* Top Step Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          {step === 'review' ? 'Back to Products' : step === 'products' && !editingOrder ? 'Change Customer' : 'Back'}
        </button>

        <div className="flex items-center gap-1.5">
          {(['customer', 'products', 'review'] as OrderStep[]).map((s, idx) => {
            const active = step === s
            const done =
              (s === 'customer' && Boolean(selectedCustomer) && step !== 'customer') ||
              (s === 'products' && step === 'review')
            return (
              <React.Fragment key={s}>
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold transition-colors',
                    active
                      ? 'bg-blue-600 text-white'
                      : done
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-500'
                  )}
                >
                  {idx + 1}
                </span>
                {idx < 2 && <span className="h-0.5 w-3 rounded bg-slate-200" />}
              </React.Fragment>
            )
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* STEP 1: SELECT CUSTOMER                                             */}
      {/* =================================================================== */}
      {step === 'customer' && (
        <div className="space-y-3.5">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Select Customer</h1>
            <p className="text-xs text-slate-500">Choose a clinic or dealer to start adding products</p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search customer name, code, city, or phone..."
              className="h-11 rounded-xl bg-white pl-9 pr-9 text-sm shadow-2xs"
              autoFocus
            />
            {customerSearch && (
              <button
                type="button"
                onClick={() => setCustomerSearch('')}
                className="absolute right-2.5 top-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Clear customer search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              {assignedCustomers.length === 0
                ? 'No customers assigned to your account yet.'
                : 'No customers match your search.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredCustomers.map((c) => {
                const isSelected = c.id === customerId
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCustomer(c)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-2xl border bg-white p-3.5 text-left shadow-2xs transition-all active:scale-[0.99]',
                      isSelected
                        ? 'border-blue-500 ring-1 ring-blue-500/30'
                        : 'border-slate-200 hover:border-blue-300'
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-blue-600">{c.code}</span>
                        <Badge variant="slate" className="text-[10px]">
                          {c.type}
                        </Badge>
                        {isSelected && <Badge variant="blue">Selected</Badge>}
                      </div>
                      <div className="truncate text-sm font-bold text-slate-900">{c.name}</div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" /> {c.city}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" /> {c.phone}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 2: PRODUCTS (GROUP -> SUBGROUP)                                */}
      {/* =================================================================== */}
      {step === 'products' && selectedCustomer && (
        <div className="space-y-3">
          {/* Selected Customer Banner */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                <UserCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-slate-900">{selectedCustomer.name}</div>
                <div className="truncate text-[11px] text-slate-600">
                  {selectedCustomer.code} • {selectedCustomer.city}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep('customer')}
              className="shrink-0 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
            >
              Change
            </button>
          </div>

          {/* Search Bar + Group Filter Chips */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search product name, group, subgroup, or SKU..."
                className="h-11 rounded-xl bg-white pl-9 pr-9 text-sm shadow-2xs"
              />
              {productSearch && (
                <button
                  type="button"
                  onClick={() => setProductSearch('')}
                  className="absolute right-2.5 top-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Clear product search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {groupSummaries.length > 1 && (
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveGroupFilter('ALL')}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                    activeGroupFilter === 'ALL'
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  )}
                >
                  All ({resolvedActiveProducts.length})
                </button>
                {groupSummaries.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => setActiveGroupFilter(g.name)}
                    className={cn(
                      'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                      activeGroupFilter === g.name
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                    )}
                  >
                    {g.name} ({g.count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Grouped Product Catalog (Group -> Subgroup -> Products) */}
          {groupedProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              No products found matching your search.
            </div>
          ) : (
            <div className="space-y-2.5">
              {groupedProducts.map((group, gIdx) => {
                const expanded = isGroupExpanded(group.name, gIdx)
                const groupCartQty = cartCountByGroup.get(group.name) || 0

                return (
                  <div
                    key={group.name}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                  >
                    {/* Group Header */}
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.name, expanded)}
                      className="flex w-full items-center justify-between gap-2 bg-slate-50/80 px-3.5 py-3 text-left transition-colors hover:bg-slate-100/70"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {expanded ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                        )}
                        <span className="truncate text-sm font-bold text-slate-900">{group.name}</span>
                        <span className="shrink-0 text-[11px] text-slate-500">({group.totalProducts})</span>
                      </div>
                      {groupCartQty > 0 && (
                        <Badge variant="blue" className="shrink-0 text-[10px]">
                          {groupCartQty} in order
                        </Badge>
                      )}
                    </button>

                    {/* Subgroups & Products */}
                    {expanded && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {group.subgroups.map((sg) => (
                          <div key={`${group.name}-${sg.name}`} className="p-3 space-y-2">
                            <div className="flex items-center justify-between px-0.5">
                              <span className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                                {sg.name}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {sg.products.length} item{sg.products.length === 1 ? '' : 's'}
                              </span>
                            </div>

                            <div className="space-y-2">
                              {sg.products.map((p) => {
                                const inCart = cartByProductId.get(p.id)
                                return (
                                  <div
                                    key={p.id}
                                    className={cn(
                                      'flex items-center justify-between gap-2.5 rounded-xl border p-2.5 transition-colors',
                                      inCart
                                        ? 'border-blue-200 bg-blue-50/40'
                                        : 'border-slate-100 bg-white'
                                    )}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-semibold text-slate-900 leading-snug">
                                        {p.name}
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                        <span className="font-mono text-slate-600">{p.sku}</span>
                                        <span className="font-semibold text-slate-800">
                                          {formatINR(p.sellingPrice)}/{p.uom}
                                        </span>
                                        <span className={p.currentStock > 0 ? 'text-emerald-700' : 'text-amber-700'}>
                                          Stock: {p.currentStock}
                                        </span>
                                      </div>
                                    </div>

                                    {inCart ? (
                                      <div className="inline-flex shrink-0 items-center rounded-xl border border-blue-200 bg-white shadow-2xs">
                                        <button
                                          type="button"
                                          onClick={() => updateProductQty(p.id, inCart.qty - 1)}
                                          className="flex h-8 w-8 items-center justify-center text-blue-700 hover:bg-blue-50"
                                          aria-label="Decrease quantity"
                                        >
                                          <Minus className="h-3.5 w-3.5" />
                                        </button>
                                        <input
                                          type="number"
                                          min={1}
                                          value={inCart.qty}
                                          onChange={(e) =>
                                            updateProductQty(p.id, Math.max(1, Number(e.target.value) || 1))
                                          }
                                          className="h-8 w-10 border-x border-blue-100 text-center text-xs font-bold text-slate-900 focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => updateProductQty(p.id, inCart.qty + 1)}
                                          className="flex h-8 w-8 items-center justify-center text-blue-700 hover:bg-blue-50"
                                          aria-label="Increase quantity"
                                        >
                                          <Plus className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => addProductToOrder(p)}
                                        className="h-8 shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-semibold hover:bg-blue-700"
                                      >
                                        <Plus className="h-3.5 w-3.5" /> Add
                                      </Button>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Sticky Bottom Cart Bar */}
          {items.length > 0 && (
            <div className="fixed inset-x-0 bottom-16 z-20 mx-auto max-w-2xl px-3.5 pb-2">
              <button
                type="button"
                onClick={() => {
                  setStep('review')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-blue-600 px-4 py-3 text-white shadow-lg transition-colors hover:bg-blue-700 active:scale-[0.99]"
              >
                <div className="flex items-center gap-2.5 text-left">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                    <ShoppingCart className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold leading-tight">
                      {items.length} product{items.length === 1 ? '' : 's'} • {totalQty} qty
                    </div>
                    <div className="text-[11px] text-blue-100 tabular-nums">{formatINR(totals.grandTotal)}</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold">
                  Review &amp; Submit <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 3: REVIEW & SUBMIT ORDER                                       */}
      {/* =================================================================== */}
      {step === 'review' && selectedCustomer && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {editingOrder ? `Edit Draft — ${editingOrder.orderNumber}` : 'Review & Submit Order'}
              </h1>
              <p className="text-xs text-slate-500">
                {selectedCustomer.name} ({selectedCustomer.code})
              </p>
            </div>
            <Badge variant="blue">{items.length} item{items.length === 1 ? '' : 's'}</Badge>
          </div>

          {/* Order Items */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Order Items</h2>
              <button
                type="button"
                onClick={() => setStep('products')}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                + Add More
              </button>
            </div>

            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                No products in this order.
              </div>
            ) : (
              <div className="space-y-2.5">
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
                        onClick={() => updateProductQty(it.productId, 0)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        title="Remove product"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() => updateProductQty(it.productId, it.qty - 1)}
                          className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={it.qty}
                          onChange={(e) =>
                            updateProductQty(it.productId, Math.max(1, Number(e.target.value) || 1))
                          }
                          className="h-8 w-12 border-x border-slate-200 text-center text-xs font-bold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updateProductQty(it.productId, it.qty + 1)}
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

          {/* Order Details & Totals */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Order Date</label>
              <Input
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="h-10 rounded-xl text-sm"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <label htmlFor="salesman-include-gst" className="cursor-pointer text-xs font-semibold text-slate-800">
                  Include GST
                </label>
                <p className="text-[11px] text-slate-500">
                  {includeGst ? 'GST will be calculated on this order' : 'Off by default — excludes GST'}
                </p>
              </div>
              <Switch id="salesman-include-gst" checked={includeGst} onCheckedChange={handleToggleGst} />
            </div>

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
                <span className="tabular-nums">
                  {formatINR(totals.cgstTotal + totals.sgstTotal + totals.igstTotal)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-navy-900">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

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
      )}
    </div>
  )
}
