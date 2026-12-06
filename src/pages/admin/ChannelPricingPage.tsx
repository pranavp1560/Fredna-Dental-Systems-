import React, { useMemo, useState } from 'react'
import { Download, Edit3, Percent, Plus, RotateCcw, Search, Tag } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR, toISODate } from '@/lib/formatters'
import { round2 } from '@/lib/erp-engine'
import { exportToExcel } from '@/lib/export-utils'
import type { CustomerType, PriceList, Product } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const SEGMENTS: Array<CustomerType | 'All'> = [
  'Dental Clinic',
  'Dentist',
  'Hospital',
  'Dealer',
  'Distributor',
  'Retail Customer',
  'All',
]

export function ChannelPricingPage() {
  const {
    state,
    addPriceList,
    updatePriceList,
    setChannelPriceOverride,
    clearChannelPriceOverride,
    notify,
  } = useERP()

  const [selectedTierId, setSelectedTierId] = useState<string>(state.priceLists[2]?.id || state.priceLists[0]?.id || '')
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('ALL')
  const [tierModalOpen, setTierModalOpen] = useState(false)
  const [editingTier, setEditingTier] = useState<PriceList | null>(null)
  const [editingPriceProd, setEditingPriceProd] = useState<Product | null>(null)
  const [overrideInput, setOverrideInput] = useState<number>(0)

  const [tierForm, setTierForm] = useState<Omit<PriceList, 'id'>>({
    name: '',
    customerSegment: 'Dealer',
    discountPercent: 10,
    minOrderAmount: 25000,
    effectiveFrom: toISODate(),
    status: 'Active',
    description: '',
  })

  const selectedTier = useMemo(
    () => state.priceLists.find((pl) => pl.id === selectedTierId) || state.priceLists[0],
    [state.priceLists, selectedTierId]
  )

  const tierOverrides = state.channelPriceOverrides[selectedTier?.id || ''] || {}

  const categories = useMemo(
    () => Array.from(new Set(state.products.map((p) => p.category))),
    [state.products]
  )

  const customerCounts = useMemo(() => {
    const map = new Map<string, number>()
    state.customers.forEach((c) => map.set(c.type, (map.get(c.type) || 0) + 1))
    return map
  }, [state.customers])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.products.filter((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    })
  }, [state.products, catFilter, search])

  const getEffectiveChannelPrice = (p: Product, tier?: PriceList) => {
    if (!tier) return { price: p.sellingPrice, isCustom: false }
    const custom = state.channelPriceOverrides[tier.id]?.[p.id]
    if (custom !== undefined) return { price: custom, isCustom: true }
    const computed = round2(p.sellingPrice * (1 - tier.discountPercent / 100))
    return { price: computed, isCustom: false }
  }

  const openAddTier = () => {
    setEditingTier(null)
    setTierForm({
      name: '',
      customerSegment: 'Dealer',
      discountPercent: 10,
      minOrderAmount: 25000,
      effectiveFrom: toISODate(),
      status: 'Active',
      description: '',
    })
    setTierModalOpen(true)
  }

  const openEditTier = (pl: PriceList) => {
    setEditingTier(pl)
    const { id: _id, ...rest } = pl
    setTierForm(rest)
    setTierModalOpen(true)
  }

  const handleSaveTier = (e: React.FormEvent) => {
    e.preventDefault()
    if (!tierForm.name.trim()) {
      notify('Missing Name', 'Channel tier name is required.', 'error')
      return
    }
    if (editingTier) {
      updatePriceList({ ...tierForm, id: editingTier.id })
    } else {
      const created = addPriceList(tierForm)
      setSelectedTierId(created.id)
    }
    setTierModalOpen(false)
  }

  const openOverrideModal = (p: Product) => {
    const { price } = getEffectiveChannelPrice(p, selectedTier)
    setEditingPriceProd(p)
    setOverrideInput(price)
  }

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPriceProd || !selectedTier) return
    setChannelPriceOverride(selectedTier.id, editingPriceProd.id, overrideInput)
    setEditingPriceProd(null)
  }

  const handleExportRateCard = () => {
    if (!selectedTier) return
    const rows = filteredProducts.map((p) => {
      const { price, isCustom } = getEffectiveChannelPrice(p, selectedTier)
      const marginPct = price > 0 ? round2(((price - p.purchasePrice) / price) * 100) : 0
      return {
        SKU: p.sku,
        'Product Name': p.name,
        Category: p.category,
        UOM: p.uom,
        'GST %': p.gstRate,
        MRP: p.mrp,
        'Base Selling Price': p.sellingPrice,
        'Channel Rate': price,
        'Pricing Rule': isCustom ? 'Custom SKU Override' : `${selectedTier.discountPercent}% Tier Discount`,
        'Gross Margin %': `${marginPct}%`,
      }
    })
    exportToExcel(rows, `fds-channel-rates-${selectedTier.customerSegment.toLowerCase().replace(/\s+/g, '-')}`, 'ChannelRates')
    notify('Channel Rate Card Exported', `Downloaded ${rows.length} SKU prices for ${selectedTier.name}.`)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Channel Pricing & Rate Cards"
        subtitle="Manage B2B sales channels (Clinics, Hospitals, Dealers, Distributors) and per-SKU channel rate overrides"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExportRateCard}>
              <Download className="h-3.5 w-3.5" /> Export Rate Card (.xlsx)
            </Button>
            <Button variant="accent" size="sm" onClick={openAddTier}>
              <Plus className="h-3.5 w-3.5" /> Add Channel Tier
            </Button>
          </>
        }
      />

      {/* Sales Channel Tiers */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {state.priceLists.map((pl) => {
          const isSelected = selectedTier?.id === pl.id
          const custCount =
            pl.customerSegment === 'All'
              ? state.customers.length
              : customerCounts.get(pl.customerSegment) || 0
          const overrideCount = Object.keys(state.channelPriceOverrides[pl.id] || {}).length

          return (
            <Card
              key={pl.id}
              onClick={() => setSelectedTierId(pl.id)}
              className={cn(
                'cursor-pointer transition-all',
                isSelected
                  ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                  : 'hover:border-slate-300'
              )}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="blue">{pl.customerSegment}</Badge>
                  <StatusBadge status={pl.status} />
                </div>
                <CardTitle className="mt-2 text-sm leading-snug">{pl.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex items-baseline justify-between">
                  <span className="text-slate-500">Tier Discount</span>
                  <span className="text-lg font-bold text-navy-900">{pl.discountPercent}%</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Customers: {custCount}</span>
                  <span>Overrides: {overrideCount}</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <span>Eff: {formatDate(pl.effectiveFrom)}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      openEditTier(pl)
                    }}
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Product Channel Price Matrix */}
      {selectedTier && (
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Tag className="h-4 w-4 text-blue-600" />
                {selectedTier.name} — FDS SKU Rate Card ({filteredProducts.length} SKUs)
              </CardTitle>
              <CardDescription>
                Default discount: <strong>{selectedTier.discountPercent}%</strong> off Base Selling Price
                {selectedTier.minOrderAmount ? ` • Min Order: ${formatINR(selectedTier.minOrderAmount)}` : ''}
                {Object.keys(tierOverrides).length > 0
                  ? ` • ${Object.keys(tierOverrides).length} custom SKU overrides active`
                  : ''}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU or product..."
                  className="h-8 bg-white pl-8 text-xs"
                />
              </div>
              <Select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-8 w-48 bg-white text-xs"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-slate-50 text-slate-600">
                  <th className="p-2.5 text-left">SKU</th>
                  <th className="p-2.5 text-left">Product Name</th>
                  <th className="p-2.5 text-left">Category</th>
                  <th className="p-2.5 text-right">Purchase Cost</th>
                  <th className="p-2.5 text-right">MRP</th>
                  <th className="p-2.5 text-right">Base Selling</th>
                  <th className="p-2.5 text-right">Channel Rate</th>
                  <th className="p-2.5 text-right">Margin %</th>
                  <th className="p-2.5 text-center">Pricing Rule</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const { price, isCustom } = getEffectiveChannelPrice(p, selectedTier)
                  const marginPct = price > 0 ? round2(((price - p.purchasePrice) / price) * 100) : 0
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5 font-mono text-[11px] font-semibold text-navy-900 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="p-2.5 font-medium text-slate-900">{p.name}</td>
                      <td className="p-2.5">
                        <Badge variant="slate">{p.category}</Badge>
                      </td>
                      <td className="p-2.5 text-right tabular-nums text-slate-500">
                        {formatINR(p.purchasePrice)}
                      </td>
                      <td className="p-2.5 text-right tabular-nums text-slate-500">{formatINR(p.mrp)}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatINR(p.sellingPrice)}</td>
                      <td className="p-2.5 text-right font-bold tabular-nums text-navy-900">
                        {formatINR(price)}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">
                        <span
                          className={cn(
                            'font-semibold',
                            marginPct >= 25
                              ? 'text-emerald-700'
                              : marginPct >= 15
                                ? 'text-blue-700'
                                : 'text-amber-700'
                          )}
                        >
                          {marginPct}%
                        </span>
                      </td>
                      <td className="p-2.5 text-center">
                        {isCustom ? (
                          <Badge variant="purple">Custom Override</Badge>
                        ) : (
                          <Badge variant="green" className="gap-1">
                            <Percent className="h-2.5 w-2.5" /> {selectedTier.discountPercent}% Off
                          </Badge>
                        )}
                      </td>
                      <td className="p-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="outline" onClick={() => openOverrideModal(p)}>
                            <Edit3 className="h-3 w-3" /> Set Rate
                          </Button>
                          {isCustom && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => clearChannelPriceOverride(selectedTier.id, p.id)}
                              title="Reset to tier discount"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Add / Edit Channel Tier Modal */}
      <Dialog open={tierModalOpen} onOpenChange={setTierModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingTier ? `Edit Channel Tier` : 'Add Sales Channel Tier'}</DialogTitle>
            <DialogDescription>
              Configure default discount percentage and minimum order value for a customer channel.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTier} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="sm:col-span-2">
              <label className="font-medium text-slate-700">Channel Tier Name *</label>
              <Input
                value={tierForm.name}
                onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })}
                placeholder="e.g. Gold Implant Partner (18% Off)"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Customer Segment</label>
              <Select
                value={tierForm.customerSegment}
                onChange={(e) =>
                  setTierForm({ ...tierForm, customerSegment: e.target.value as PriceList['customerSegment'] })
                }
              >
                {SEGMENTS.map((seg) => (
                  <option key={seg} value={seg}>
                    {seg}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="font-medium text-slate-700">Default Discount (%)</label>
              <Input
                type="number"
                min={0}
                max={60}
                step="0.5"
                value={tierForm.discountPercent}
                onChange={(e) => setTierForm({ ...tierForm, discountPercent: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Min Order Value (₹)</label>
              <Input
                type="number"
                min={0}
                value={tierForm.minOrderAmount || 0}
                onChange={(e) => setTierForm({ ...tierForm, minOrderAmount: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Effective From</label>
              <Input
                type="date"
                value={tierForm.effectiveFrom}
                onChange={(e) => setTierForm({ ...tierForm, effectiveFrom: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-medium text-slate-700">Status</label>
              <Select
                value={tierForm.status}
                onChange={(e) => setTierForm({ ...tierForm, status: e.target.value as PriceList['status'] })}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label className="font-medium text-slate-700">Description</label>
              <Textarea
                rows={2}
                value={tierForm.description}
                onChange={(e) => setTierForm({ ...tierForm, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 border-t pt-3 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setTierModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                {editingTier ? 'Save Tier' : 'Create Tier'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Custom SKU Override Modal */}
      <Dialog open={Boolean(editingPriceProd)} onOpenChange={(o) => !o && setEditingPriceProd(null)}>
        <DialogContent className="max-w-md">
          {editingPriceProd && selectedTier && (
            <>
              <DialogHeader>
                <DialogTitle>Set Custom Channel Rate</DialogTitle>
                <DialogDescription>
                  {editingPriceProd.name} ({editingPriceProd.sku}) • {selectedTier.name}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveOverride} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 rounded-lg border bg-slate-50 p-3">
                  <div>
                    <div className="text-slate-500">Purchase Cost</div>
                    <div className="font-semibold">{formatINR(editingPriceProd.purchasePrice)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Base Selling Price</div>
                    <div className="font-semibold">{formatINR(editingPriceProd.sellingPrice)}</div>
                  </div>
                </div>
                <div>
                  <label className="font-medium text-slate-700">Custom Channel Rate (₹ excl. GST)</label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={overrideInput}
                    onChange={(e) => setOverrideInput(Number(e.target.value))}
                    className="mt-1"
                  />
                </div>
                <div className="flex justify-end gap-2 border-t pt-3">
                  <Button type="button" variant="outline" onClick={() => setEditingPriceProd(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="accent">Save Custom Rate</Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
