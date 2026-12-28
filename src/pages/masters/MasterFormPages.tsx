import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useERP } from '@/store/ERPContext'
import type {
  Customer,
  CustomerType,
  GSTRate,
  ProductGroup,
  ProductSubgroup,
  Supplier,
  SurgicalGuideProduct,
} from '@/types/erp'
import { FieldLabel, FormPageLayout, FormSectionCard } from '@/components/shared/FormPageLayout'
import { Input, Select, Textarea } from '@/components/ui/input'

const CUSTOMER_TYPES: CustomerType[] = ['Dental Clinic', 'Dentist', 'Hospital', 'Dealer', 'Distributor', 'Retail Customer']

export function CustomerFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, addCustomer, updateCustomer, notify } = useERP()

  const editing = id ? state.customers.find((c) => c.id === id) : undefined
  const isEdit = Boolean(editing)

  const [form, setForm] = useState<Omit<Customer, 'id'>>(() =>
    editing
      ? (({ id: _id, ...rest }) => rest)(editing)
      : {
          code: `C-${1001 + state.customers.length}`,
          name: '',
          type: 'Dental Clinic',
          gstin: '',
          contactPerson: '',
          phone: '+91 ',
          email: '',
          billingAddress: '',
          shippingAddress: '',
          city: 'Mumbai',
          state: 'Maharashtra',
          stateCode: '27',
          creditLimit: 400000,
          creditDays: 30,
          openingBalance: 0,
          salesperson: 'Rohan Deshpande',
          status: 'Active',
        }
  )

  useEffect(() => {
    if (editing) {
      const { id: _id, ...rest } = editing
      setForm(rest)
    }
  }, [editing])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      notify('Validation Error', 'Customer Name is required.', 'error')
      return
    }
    if (editing) updateCustomer({ ...form, id: editing.id })
    else addCustomer({ ...form, shippingAddress: form.shippingAddress || form.billingAddress })
    navigate('/customers')
  }

  return (
    <FormPageLayout
      sectionLabel="Masters"
      backLabel="Customers"
      backPath="/customers"
      title={isEdit ? `Edit Customer — ${editing?.code}` : 'New Customer'}
      subtitle="Manage clinic, hospital, and dealer details used across orders, surgical guides, and ledger statements."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Customer Changes' : 'Add Customer'}
    >
      <FormSectionCard title="Basic Information & GST" description="Customer code, business category, GSTIN, and status">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Customer Code" required />
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Customer Type" />
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CustomerType })}>
              {CUSTOMER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Status" />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Customer / Clinic Name" required />
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="GSTIN" />
            <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} placeholder="Optional for unregistered" />
          </div>
        </div>
      </FormSectionCard>

      <FormSectionCard title="Contact, Addresses & Credit Terms" description="Primary contact, addresses, state code for GST, and credit limit">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Contact Person" />
            <Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Mobile Number" />
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Email" />
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <FieldLabel label="Billing Address" />
            <Input value={form.billingAddress} onChange={(e) => setForm({ ...form, billingAddress: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <FieldLabel label="Shipping Address" />
            <Input value={form.shippingAddress} onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })} placeholder="Defaults to Billing Address if blank" />
          </div>
          <div className="space-y-1">
            <FieldLabel label="City" />
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="State & Code" />
            <div className="flex gap-2">
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              <Input value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} className="w-20" />
            </div>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Opening Balance (INR)" />
            <Input type="number" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: Number(e.target.value) })} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}

export function VendorFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, addSupplier, updateSupplier, notify } = useERP()

  const editing = id ? state.suppliers.find((s) => s.id === id) : undefined
  const isEdit = Boolean(editing)

  const [form, setForm] = useState<Omit<Supplier, 'id'>>(() =>
    editing
      ? (({ id: _id, ...rest }) => rest)(editing)
      : {
          code: `S-${2001 + state.suppliers.length}`,
          name: '',
          gstin: '',
          contactPerson: '',
          phone: '+91 ',
          email: '',
          address: '',
          city: 'Mumbai',
          state: 'Maharashtra',
          stateCode: '27',
          paymentTerms: 'Net 30 Days',
          openingBalance: 0,
          categoryFocus: 'Dental Implants & Prosthetics',
          status: 'Active',
        }
  )

  useEffect(() => {
    if (editing) {
      const { id: _id, ...rest } = editing
      setForm(rest)
    }
  }, [editing])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      notify('Validation Error', 'Vendor Name is required.', 'error')
      return
    }
    if (editing) updateSupplier({ ...form, id: editing.id })
    else addSupplier(form)
    navigate('/vendors')
  }

  return (
    <FormPageLayout
      sectionLabel="Masters"
      backLabel="Vendors"
      backPath="/vendors"
      title={isEdit ? `Edit Vendor — ${editing?.code}` : 'New Vendor'}
      subtitle="Supplier master details used for purchase bills, debit notes, and Tally creditor ledgers."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Vendor Changes' : 'Add Vendor'}
    >
      <FormSectionCard title="Vendor Profile & Tax Registration" description="Vendor code, trade name, GSTIN, and product specialization">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Vendor Code" required />
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Vendor Name" required />
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="GSTIN" />
            <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Category Focus" />
            <Input value={form.categoryFocus} onChange={(e) => setForm({ ...form, categoryFocus: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Status" />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </div>
        </div>
      </FormSectionCard>

      <FormSectionCard title="Contact & Address" description="Vendor communication and interstate GST state code">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Contact Person" />
            <Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Phone" />
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Email" />
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <FieldLabel label="Address" />
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="City" />
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div className="space-y-1">
            <FieldLabel label="State & Code" />
            <div className="flex gap-2">
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              <Input value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} className="w-20" />
            </div>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Payment Terms" />
            <Input value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}

export function ProductGroupFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, addProductGroup, updateProductGroup, notify } = useERP()

  const editing = id ? state.productGroups.find((g) => g.id === id) : undefined
  const isEdit = Boolean(editing)

  const [form, setForm] = useState<Omit<ProductGroup, 'id'>>(() =>
    editing
      ? (({ id: _id, ...rest }) => rest)(editing)
      : {
          code: `GRP-0${state.productGroups.length + 1}`,
          name: '',
          description: '',
          status: 'Active',
        }
  )

  useEffect(() => {
    if (editing) {
      const { id: _id, ...rest } = editing
      setForm(rest)
    }
  }, [editing])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      notify('Validation Error', 'Group Name is required.', 'error')
      return
    }
    if (editing) updateProductGroup({ ...form, id: editing.id })
    else addProductGroup(form)
    navigate('/product-groups')
  }

  return (
    <FormPageLayout
      sectionLabel="Masters"
      backLabel="Product Group"
      backPath="/product-groups"
      title={isEdit ? `Edit Product Group — ${editing?.code}` : 'New Product Group'}
      subtitle="Top-level dental category used to organize Products, Subgroups, and Reports."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Group' : 'Add Product Group'}
    >
      <FormSectionCard title="Product Group Details" description="Enter group code, name, status, and description">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Group Code" required />
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Group Name" required />
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Status" />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-3">
            <FieldLabel label="Description" />
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}

export function ProductSubgroupFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, addProductSubgroup, updateProductSubgroup, notify } = useERP()

  const editing = id ? state.productSubgroups.find((s) => s.id === id) : undefined
  const isEdit = Boolean(editing)

  const [form, setForm] = useState<Omit<ProductSubgroup, 'id'>>(() =>
    editing
      ? (({ id: _id, ...rest }) => rest)(editing)
      : {
          code: `SUB-0${state.productSubgroups.length + 1}`,
          name: '',
          productGroupId: state.productGroups[0]?.id || '',
          description: '',
          status: 'Active',
        }
  )

  useEffect(() => {
    if (editing) {
      const { id: _id, ...rest } = editing
      setForm(rest)
    }
  }, [editing])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.productGroupId) {
      notify('Validation Error', 'Subgroup Name and Parent Product Group are required.', 'error')
      return
    }
    if (editing) updateProductSubgroup({ ...form, id: editing.id })
    else addProductSubgroup(form)
    navigate('/product-subgroups')
  }

  return (
    <FormPageLayout
      sectionLabel="Masters"
      backLabel="Product Subgroup"
      backPath="/product-subgroups"
      title={isEdit ? `Edit Product Subgroup — ${editing?.code}` : 'New Product Subgroup'}
      subtitle="Link each subgroup to its parent Product Group."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Subgroup' : 'Add Product Subgroup'}
    >
      <FormSectionCard title="Product Subgroup Details" description="Specify parent product group, subgroup code, and name">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <FieldLabel label="Parent Product Group" required />
            <Select value={form.productGroupId} onChange={(e) => setForm({ ...form, productGroupId: e.target.value })}>
              {state.productGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.code})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Subgroup Code" required />
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Subgroup Name" required />
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Status" />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Description" />
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}

export function SurgicalGuideProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, addSurgicalGuideProduct, updateSurgicalGuideProduct, notify } = useERP()

  const editing = id ? state.surgicalGuideProducts.find((p) => p.id === id) : undefined
  const isEdit = Boolean(editing)

  const [form, setForm] = useState<Omit<SurgicalGuideProduct, 'id'>>(() =>
    editing
      ? (({ id: _id, ...rest }) => rest)(editing)
      : {
          code: `SGP-${String(state.surgicalGuideProducts.length + 1).padStart(3, '0')}`,
          name: '',
          hsnCode: '90211000',
          gstRate: 12,
          defaultAmount: 5500,
          status: 'Active',
          description: '',
        }
  )

  useEffect(() => {
    if (editing) {
      const { id: _id, ...rest } = editing
      setForm(rest)
    }
  }, [editing])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.code.trim() || !form.name.trim() || !form.hsnCode.trim()) {
      notify('Validation Error', 'Product Code, Product Name / Description, and HSN Code are required.', 'error')
      return
    }
    if (editing) updateSurgicalGuideProduct({ ...form, id: editing.id })
    else addSurgicalGuideProduct(form)
    navigate('/surgical-guide-products')
  }

  return (
    <FormPageLayout
      sectionLabel="Masters"
      backLabel="Surgical Guide Products"
      backPath="/surgical-guide-products"
      title={isEdit ? `Edit Surgical Guide Product — ${editing?.code}` : 'New Surgical Guide Product'}
      subtitle="Master product definition used to populate Product Description and HSN Code on Surgical Guide orders."
      onSubmit={handleSubmit}
      submitLabel={isEdit ? 'Save Changes' : 'Add Surgical Guide Product'}
    >
      <FormSectionCard title="Surgical Guide Product Details" description="Define product code, description, HSN code, GST slab, and default clinical rate">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <FieldLabel label="Product Code" required />
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Product Name / Description" required />
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="HSN Code" required />
            <Input value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <FieldLabel label="Default Amount (INR)" />
            <Input
              type="number"
              min={0}
              value={form.defaultAmount}
              onChange={(e) => setForm({ ...form, defaultAmount: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-1">
            <FieldLabel label="GST %" />
            <Select value={String(form.gstRate)} onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) as GSTRate })}>
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
            </Select>
          </div>
          <div className="space-y-1">
            <FieldLabel label="Status" />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <FieldLabel label="Clinical Specification Notes" />
            <Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
      </FormSectionCard>
    </FormPageLayout>
  )
}
