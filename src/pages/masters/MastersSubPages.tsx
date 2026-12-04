import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatINR } from '@/lib/formatters'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function CategoriesMasterPage() {
  const { state } = useERP()
  const navigate = useNavigate()

  const summary = useMemo(() => {
    const map = new Map<string, { category: string; skus: number; units: number; value: number }>()
    state.products.forEach((p) => {
      const prev = map.get(p.category) || { category: p.category, skus: 0, units: 0, value: 0 }
      prev.skus += 1
      prev.units += p.currentStock
      prev.value += p.currentStock * p.purchasePrice
      map.set(p.category, prev)
    })
    return Array.from(map.values())
  }, [state.products])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products & Categories Master"
        subtitle="8 core dental product categories managed in Fredna Dental Systems ERP"
        actions={
          <Button variant="accent" size="sm" onClick={() => navigate('/inventory/products')}>
            Open Product Master (85 SKUs)
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {summary.map((s) => (
          <Card key={s.category} className="cursor-pointer hover:border-blue-300" onClick={() => navigate('/inventory/products')}>
            <CardHeader>
              <CardTitle>{s.category}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">SKUs:</span><strong>{s.skus}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Stock Units:</span><strong>{s.units}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Stock Value:</span><strong className="text-navy-900">{formatINR(s.value)}</strong></div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function PriceListsPage() {
  const { state } = useERP()
  return (
    <div className="space-y-4">
      <PageHeader title="Price Lists Master" subtitle="Customer-segment pricing tiers across Clinics, Hospitals & Distributors" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {state.priceLists.map((pl) => (
          <Card key={pl.id}>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>{pl.name}</CardTitle>
              <StatusBadge status={pl.status} />
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div>Segment: <strong>{pl.customerSegment}</strong></div>
              <div>Default Tier Discount: <strong className="text-blue-700">{pl.discountPercent}%</strong></div>
              <p className="text-slate-500">{pl.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function TaxHSNPage() {
  const { state } = useERP()
  const hsnRows = useMemo(() => {
    const map = new Map<string, { hsn: string; gstRate: number; count: number; sample: string }>()
    state.products.forEach((p) => {
      const prev = map.get(p.hsnCode) || { hsn: p.hsnCode, gstRate: p.gstRate, count: 0, sample: p.name }
      prev.count += 1
      map.set(p.hsnCode, prev)
    })
    return Array.from(map.values())
  }, [state.products])

  return (
    <div className="space-y-4">
      <PageHeader title="Tax & HSN Code Master" subtitle="GST tax slabs and HSN mappings across dental products" />
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-left">HSN Code</th>
                <th className="p-3 text-center">GST Slab</th>
                <th className="p-3 text-center">CGST + SGST</th>
                <th className="p-3 text-center">IGST</th>
                <th className="p-3 text-right">Mapped Products</th>
                <th className="p-3 text-left">Sample Dental Product</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {hsnRows.map((h) => (
                <tr key={h.hsn}>
                  <td className="p-3 font-mono font-semibold text-navy-900">{h.hsn}</td>
                  <td className="p-3 text-center font-semibold">{h.gstRate}%</td>
                  <td className="p-3 text-center">{h.gstRate / 2}% + {h.gstRate / 2}%</td>
                  <td className="p-3 text-center">{h.gstRate}%</td>
                  <td className="p-3 text-right">{h.count} SKUs</td>
                  <td className="p-3 text-slate-600">{h.sample}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}

export function WarehousesPage() {
  const { state, addWarehouse } = useERP()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [city, setCity] = useState('Nashik')
  const [manager, setManager] = useState('')

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    addWarehouse({
      code: code || `WH-${state.warehouses.length + 1}`,
      name,
      location: `${city} Industrial Hub`,
      city,
      state: 'Maharashtra',
      manager: manager || 'Store Supervisor',
      isDefault: false,
    })
    setOpen(false)
    setName('')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Warehouses & Depots"
        subtitle="Manage multi-location dental inventory hubs"
        actions={
          <Button variant="accent" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Warehouse
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {state.warehouses.map((w) => (
          <Card key={w.id}>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>{w.name}</CardTitle>
              {w.isDefault && <StatusBadge status="Active" />}
            </CardHeader>
            <CardContent className="space-y-1 text-xs text-slate-600">
              <div>Code: <strong className="font-mono text-slate-900">{w.code}</strong></div>
              <div>Location: {w.location}</div>
              <div>City / State: {w.city}, {w.state}</div>
              <div>Manager: <strong>{w.manager}</strong></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Warehouse</DialogTitle></DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div><label className="text-xs font-medium">Code</label><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="WH-NSK-04" required /></div>
            <div><label className="text-xs font-medium">Warehouse Name</label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nashik Regional Depot" required /></div>
            <div><label className="text-xs font-medium">City</label><Input value={city} onChange={(e) => setCity(e.target.value)} required /></div>
            <div><label className="text-xs font-medium">Manager</label><Input value={manager} onChange={(e) => setManager(e.target.value)} required /></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent">Save</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
