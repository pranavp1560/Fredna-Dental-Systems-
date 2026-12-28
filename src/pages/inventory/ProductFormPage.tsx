import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useERP } from '@/store/ERPContext'
import type { GSTRate, Product, UnitOfMeasurement } from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { Input, Select, Textarea } from '@/components/ui/input'

const UOMS: UnitOfMeasurement[] = ['PCS', 'BOX', 'SET', 'KIT', 'PACK', 'ML', 'GM', 'TUBE']

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, addProduct, updateProduct, notify } = useERP()

  const editing = id ? state.products.find((p) => p.id === id) : undefined
  const isEdit = Boolean(editing)

  const defaultGroup = state.productGroups[0]
  const defaultSubgroup = state.productSubgroups.find((s) => s.productGroupId === defaultGroup?.id)

  const [form, setForm] = useState<Omit<Product, 'id'>>(() =>
    editing
      ? (({ id: _id, ...rest }) => rest)(editing)
      : {
          sku: `FDS-SKU-${state.products.length + 101}`,
          name: '',
          category: defaultGroup?.name || 'Dental Implants',
          productGroupId: defaultGroup?.id || '',
          productSubgroupId: defaultSubgroup?.id || '',
          productSubgroup: defaultSubgroup?.name || '',
          brand: 'Fredna Dental',
          hsnCode: '90212900',
          gstRate: state.companySettings.defaultGstRate,
          uom: state.companySettings.defaultUom,
          purchasePrice: 1200,
          sellingPrice: 1850,
          mrp: 2200,
          minStockLevel: 15,
          currentStock: 30,
          reservedStock: 0,
          batchTrackingEnabled: true,
          expiryTrackingEnabled: false,
          status: 'Active',
          description: '',
          defaultWarehouseId: 'WH-MUM',
        }
  )

  useEffect(() => {
    if (editing) {
      const { id: _id, ...rest } = editing
      setForm(rest)
    }
  }, [editing])

  if (id && !editing) {
    return (
      <div className="p-6 text-sm text-slate-600">
        Product not found.{' '}
        <button type="button" onClick={() => navigate('/products')} className="text-blue-600 underline">
          Back to Products
        </button>
      </div>
    )
  }

  const handleGroupChange = (gid: string) => {
    const grp = state.productGroups.find((g) => g.id === gid)
    const firstSub = state.productSubgroups.find((s) => s.productGroupId === gid)
    setForm((prev) => ({
      ...prev,
      productGroupId: gid,
      category: grp?.name || prev.category,
      productSubgroupId: firstSub?.id || '',
      productSubgroup: firstSub?.name || '',
    }))
  }

  const handleSubgroupChange = (sgid: string) => {
    const sg = state.productSubgroups.find((s) => s.id === sgid)
    setForm((prev) => ({
      ...prev,
      productSubgroupId: sgid,
      productSubgroup: sg?.name || '',
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.sku.trim() || !form.name.trim()) {
      notify('Validation Error', 'Product SKU and Name are required.', 'error')
      return
    }
    if (editing) updateProduct({ ...form, id: editing.id })
    else addProduct(form)
    navigate('/products')
  }

  return (
    <FormPageLayout
      sectionLabel="Inventory"
      backLabel="Products"
      backPath="/products"
      title={isEdit ? `Edit Product — ${editing?.sku}` : 'New Product'}
      subtitle="Configure product classification, GST/HSN codes, pricing, and opening inventory."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Product Changes' : 'Add Product'}
    >
      <FormSectionCard title="Classification & Identification" description="SKU, product name, group/subgroup, and unit of measurement">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Product Code / SKU" required />
            <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Product Name" required />
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Product Group" />
            <Select value={form.productGroupId || ''} onChange={(e) => handleGroupChange(e.target.value)}>
              {state.productGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Product Subgroup" />
            <Select value={form.productSubgroupId || ''} onChange={(e) => handleSubgroupChange(e.target.value)}>
              <option value="">-- Optional --</option>
              {state.productSubgroups
                .filter((s) => !form.productGroupId || s.productGroupId === form.productGroupId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Unit of Measurement (UOM)" />
            <Select value={form.uom} onChange={(e) => setForm({ ...form, uom: e.target.value as UnitOfMeasurement })}>
              {UOMS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </FormSectionCard>

      <FormSectionCard title="Taxation, Pricing & Stock" description="HSN code, GST slab, purchase/selling prices, and inventory levels">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <FieldLabel label="HSN Code" />
            <Input value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="GST Rate (%)" />
            <Select value={String(form.gstRate)} onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) as GSTRate })}>
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Purchase Price (INR)" required />
            <Input type="number" min={0} value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Selling Price (INR)" required />
            <Input type="number" min={0} value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Available Stock" />
            <Input type="number" min={0} value={form.currentStock} onChange={(e) => setForm({ ...form, currentStock: Number(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Minimum Stock Level" />
            <Input type="number" min={0} value={form.minStockLevel} onChange={(e) => setForm({ ...form, minStockLevel: Number(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Status" />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Product['status'] })}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Discontinued">Discontinued</option>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <FieldLabel label="Description / Clinical Notes" />
            <Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}
