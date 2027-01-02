import React from 'react'
import { useERP, type CatalogProductImportRow } from '@/store/ERPContext'
import {
  buildProductSku,
  generateUniqueCode5,
  getRowValue,
  isSkuFormulaPlaceholder,
  normalizeLabel,
  normalizeLookupKey,
  parseGstRate,
  parseUom,
} from '@/lib/catalog-codes'
import { calculateGST, calculateLineItem, round2 } from '@/lib/erp-engine'
import { addDaysISO, toISODate } from '@/lib/formatters'
import type {
  CreditNote,
  Customer,
  CustomerType,
  DebitNote,
  GSTRate,
  ImportType,
  LineItemBase,
  ModuleKey,
  Product,
  ProductGroup,
  ProductSubgroup,
  Supplier,
  SurgicalGuideOrder,
  SurgicalGuideProduct,
  UnitOfMeasurement,
} from '@/types/erp'
import {
  ThreeStepImportPage,
  type InstructionColumnDef,
  type ValidatedImportRow,
} from '@/components/shared/ThreeStepImportPage'

export type ImportModuleSlug =
  | 'orders'
  | 'purchases'
  | 'creditNotes'
  | 'debitNotes'
  | 'products'
  | 'customers'
  | 'vendors'
  | 'productGroups'
  | 'productSubgroups'
  | 'surgicalGuides'
  | 'surgicalGuideProducts'

const IS_ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function ModuleImportPage({ moduleSlug }: { moduleSlug: ImportModuleSlug }) {
  const {
    state,
    importSalesOrders,
    importPurchases,
    importCreditNotes,
    importDebitNotes,
    importCatalogProducts,
    importCustomers,
    importSuppliers,
    importProductGroups,
    importProductSubgroups,
    importSurgicalGuides,
    importSurgicalGuideProducts,
  } = useERP()

  const today = toISODate()
  const customerByCode = new Map(state.customers.map((c) => [c.code.toLowerCase(), c]))
  const supplierByCode = new Map(state.suppliers.map((s) => [s.code.toLowerCase(), s]))
  const productBySku = new Map(state.products.map((p) => [p.sku.toLowerCase(), p]))

  if (moduleSlug === 'orders') {
    const sampleCustomer = state.customers[0]?.code || 'C-1001'
    const sampleSku = state.products[0]?.sku || 'FDS-IMP-001'
    const sampleRate = state.products[0]?.sellingPrice || 3450
    const instructions: InstructionColumnDef[] = [
      { Column: 'Customer Code', Required: 'Yes', Format: 'Text (Existing Code)', Example: sampleCustomer, Notes: 'Must match an active Customer Code in Customers master' },
      { Column: 'SKU', Required: 'Yes', Format: 'Text (Existing SKU)', Example: sampleSku, Notes: 'Must match a valid Product SKU in Products master' },
      { Column: 'Qty', Required: 'Yes', Format: 'Positive Integer', Example: '10', Notes: 'Must be greater than 0' },
      { Column: 'Rate', Required: 'No', Format: 'Decimal', Example: String(sampleRate), Notes: 'Defaults to product selling price if omitted' },
      { Column: 'Order Date', Required: 'No', Format: 'YYYY-MM-DD', Example: today, Notes: 'Defaults to current date if blank' },
      { Column: 'Salesperson', Required: 'No', Format: 'Text', Example: 'Rohan Deshpande', Notes: 'Optional sales executive name' },
    ]
    return (
      <ThreeStepImportPage<{
        customerId: string
        orderDate: string
        expectedDeliveryDate: string
        salesperson: string
        items: LineItemBase[]
        notes?: string
      }>
        sectionLabel="Operations"
        backLabel="Orders"
        backPath="/orders"
        title="Import Orders"
        subtitle="Bulk import sales orders into Draft status using the 3-step template, validation, and background import flow."
        importType="Orders"
        moduleKey="orders"
        templateFilename="fds-orders-import-template"
        templateSampleRows={[
          { 'Customer Code': sampleCustomer, SKU: sampleSku, Qty: 10, Rate: sampleRate, 'Order Date': today, Salesperson: 'Rohan Deshpande' },
        ]}
        instructionRows={instructions}
        validationRules={[
          'Customer Code is mandatory and must exist in the Customers master.',
          'Product SKU is mandatory and must match an existing SKU in Products.',
          'Quantity must be a positive number greater than zero.',
          'Order Date, if supplied, must follow YYYY-MM-DD format.',
          'Duplicate (Customer Code + SKU + Order Date) lines in the same sheet are flagged.',
          'All imported orders automatically start in Draft status for approval workflow.',
        ]}
        validateRows={(rows) => {
          const seen = new Set<string>()
          const existingOrderLines = new Set<string>()
          for (const ord of state.salesOrders) {
            if (ord.status === 'Cancelled') continue
            for (const it of ord.items) {
              existingOrderLines.add(`${ord.customerId}|${it.productId}|${ord.orderDate}`)
            }
          }
          return rows.map((raw, idx): ValidatedImportRow<{
            customerId: string
            orderDate: string
            expectedDeliveryDate: string
            salesperson: string
            items: LineItemBase[]
            notes?: string
          }> => {
            const rowNumber = idx + 2
            const custCode = String(raw['Customer Code'] || '').trim()
            const sku = String(raw['SKU'] || '').trim()
            const qty = Number(raw['Qty'] || 0)
            const orderDate = String(raw['Order Date'] || today).trim() || today
            const cust = customerByCode.get(custCode.toLowerCase())
            const prod = productBySku.get(sku.toLowerCase())

            if (!custCode || !cust) {
              return { rowNumber, raw, status: 'invalid', reason: `Customer Code "${custCode || '(blank)'}" not found`, summaryLabel: `${custCode} • ${sku}` }
            }
            if (!sku || !prod) {
              return { rowNumber, raw, status: 'invalid', reason: `Product SKU "${sku || '(blank)'}" not found`, summaryLabel: `${custCode} • ${sku}` }
            }
            if (!(qty > 0)) {
              return { rowNumber, raw, status: 'invalid', reason: 'Qty must be greater than 0', summaryLabel: `${custCode} • ${sku}` }
            }
            if (!IS_ISO_DATE.test(orderDate)) {
              return { rowNumber, raw, status: 'invalid', reason: `Invalid date "${orderDate}" (expected YYYY-MM-DD)`, summaryLabel: `${custCode} • ${sku}` }
            }
            const dupKey = `${cust.id}|${prod.id}|${orderDate}`
            if (existingOrderLines.has(dupKey)) {
              return { rowNumber, raw, status: 'duplicate', reason: `Duplicate order already exists (${custCode} / ${sku} / ${orderDate})`, summaryLabel: `${custCode} • ${sku}` }
            }
            if (seen.has(dupKey)) {
              return { rowNumber, raw, status: 'duplicate', reason: `Duplicate order line (${custCode} / ${sku} / ${orderDate})`, summaryLabel: `${custCode} • ${sku}` }
            }
            seen.add(dupKey)
            const rate = Number(raw['Rate'] || prod.sellingPrice)
            const line = calculateLineItem({ id: `ORD-IMP-L-${rowNumber}`, product: prod, qty, rate }, state.companySettings.stateCode, cust.stateCode)
            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${cust.name} • ${prod.sku} × ${qty}`,
              parsed: {
                customerId: cust.id,
                orderDate,
                expectedDeliveryDate: addDaysISO(orderDate, 3),
                salesperson: String(raw['Salesperson'] || cust.salesperson || 'Rohan Deshpande'),
                items: [line],
                notes: 'Imported via Excel 3-step background import',
              },
            }
          })
        }}
        onConfirmImport={(items, onFailed) => importSalesOrders(items, onFailed)}
      />
    )
  }

  if (moduleSlug === 'purchases') {
    const sampleVendor = state.suppliers[0]?.code || 'S-2001'
    const sampleSku = state.products[0]?.sku || 'FDS-IMP-001'
    const sampleRate = state.products[0]?.purchasePrice || 1400
    const instructions: InstructionColumnDef[] = [
      { Column: 'Vendor Code', Required: 'Yes', Format: 'Text (Existing Code)', Example: sampleVendor, Notes: 'Must exist in Vendors master' },
      { Column: 'Supplier Invoice No', Required: 'Yes', Format: 'Text (Unique)', Example: 'VND-INV-9021', Notes: 'Duplicates against existing or current upload rejected' },
      { Column: 'SKU', Required: 'Yes', Format: 'Text (Existing SKU)', Example: sampleSku, Notes: 'Must match a valid SKU in Products' },
      { Column: 'Qty', Required: 'Yes', Format: 'Positive Integer', Example: '25', Notes: 'Automatically increases available product stock' },
      { Column: 'Purchase Price', Required: 'No', Format: 'Decimal', Example: String(sampleRate), Notes: 'Defaults to product purchase price if omitted' },
      { Column: 'Bill Date', Required: 'No', Format: 'YYYY-MM-DD', Example: today, Notes: 'Defaults to current date if omitted' },
    ]
    return (
      <ThreeStepImportPage<{
        supplierId: string
        supplierInvoiceNumber: string
        billDate: string
        dueDate: string
        items: LineItemBase[]
      }>
        sectionLabel="Operations"
        backLabel="Purchases"
        backPath="/purchases"
        title="Import Purchases"
        subtitle="Bulk import vendor purchases. Stock quantities and Stock Movement ledger entries update automatically."
        importType="Purchases"
        moduleKey="purchases"
        templateFilename="fds-purchases-import-template"
        templateSampleRows={[
          { 'Vendor Code': sampleVendor, 'Supplier Invoice No': 'VND-DEMO-901', SKU: sampleSku, Qty: 20, 'Purchase Price': sampleRate, 'Bill Date': today },
        ]}
        instructionRows={instructions}
        validationRules={[
          'Vendor Code must exist in the Vendors master.',
          'Supplier Invoice No is required and cannot duplicate existing vendor bills.',
          'Product SKU must match a valid product in the Products catalog.',
          'Quantity must be greater than 0 and Purchase Price cannot be negative.',
          'Bill Date must use YYYY-MM-DD format.',
          'Completed purchase imports immediately increase available product stock.',
        ]}
        validateRows={(rows) => {
          const existingInv = new Set(state.purchaseInvoices.map((p) => p.supplierInvoiceNumber.toLowerCase()))
          const seen = new Set<string>()
          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const vCode = String(raw['Vendor Code'] || '').trim()
            const supInv = String(raw['Supplier Invoice No'] || '').trim()
            const sku = String(raw['SKU'] || '').trim()
            const qty = Number(raw['Qty'] || 0)
            const billDate = String(raw['Bill Date'] || today).trim() || today
            const vendor = supplierByCode.get(vCode.toLowerCase())
            const prod = productBySku.get(sku.toLowerCase())

            if (!vCode || !vendor) return { rowNumber, raw, status: 'invalid', reason: `Vendor Code "${vCode || '(blank)'}" not found`, summaryLabel: `${vCode} • ${supInv}` }
            if (!supInv) return { rowNumber, raw, status: 'invalid', reason: 'Supplier Invoice No is required', summaryLabel: vCode }
            if (existingInv.has(supInv.toLowerCase()) || seen.has(supInv.toLowerCase())) {
              return { rowNumber, raw, status: 'duplicate', reason: `Duplicate Supplier Invoice No "${supInv}"`, summaryLabel: supInv }
            }
            if (!sku || !prod || !(qty > 0)) {
              return { rowNumber, raw, status: 'invalid', reason: !prod ? `SKU "${sku}" not found` : 'Qty must be > 0', summaryLabel: supInv }
            }
            if (!IS_ISO_DATE.test(billDate)) {
              return { rowNumber, raw, status: 'invalid', reason: `Invalid Bill Date "${billDate}"`, summaryLabel: supInv }
            }
            seen.add(supInv.toLowerCase())
            const rate = Number(raw['Purchase Price'] || prod.purchasePrice)
            const line = calculateLineItem({ id: `PUR-IMP-L-${rowNumber}`, product: prod, qty, rate }, state.companySettings.stateCode, vendor.stateCode)
            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${vendor.name} • ${supInv} (${prod.sku} × ${qty})`,
              parsed: { supplierId: vendor.id, supplierInvoiceNumber: supInv, billDate, dueDate: addDaysISO(billDate, 30), items: [line] },
            }
          })
        }}
        onConfirmImport={(items, onFailed) => importPurchases(items, onFailed)}
      />
    )
  }

  if (moduleSlug === 'creditNotes') {
    const sampleCustomer = state.customers[0]?.code || 'C-1001'
    const sampleSku = state.products[0]?.sku || 'FDS-IMP-001'
    return (
      <ThreeStepImportPage<{
        date: string
        customerId: string
        noteKind: CreditNote['noteKind']
        affectsInventory: boolean
        items?: LineItemBase[]
        taxableAmount: number
        cgstTotal: number
        sgstTotal: number
        igstTotal: number
        totalAmount: number
        reason: string
      }>
        sectionLabel="Operations"
        backLabel="Credit Note"
        backPath="/credit-notes"
        title="Import Credit Notes"
        subtitle="Bulk import customer Credit Notes (Goods Return increases stock; Financial Adjustment keeps stock unchanged)."
        importType="Credit Notes"
        moduleKey="creditNotes"
        templateFilename="fds-credit-notes-import-template"
        templateSampleRows={[
          { Date: today, 'Customer Code': sampleCustomer, Type: 'Goods Return', SKU: sampleSku, Qty: 2, Amount: 0, Reason: 'Accepted sterile sealed return' },
        ]}
        instructionRows={[
          { Column: 'Date', Required: 'Yes', Format: 'YYYY-MM-DD', Example: today, Notes: 'Credit Note date' },
          { Column: 'Customer Code', Required: 'Yes', Format: 'Text (Existing Code)', Example: sampleCustomer, Notes: 'Must exist in Customers master' },
          { Column: 'Type', Required: 'Yes', Format: 'Goods Return | Financial Adjustment', Example: 'Goods Return', Notes: 'Goods Return requires valid SKU & Qty' },
          { Column: 'SKU', Required: 'Conditional', Format: 'Existing SKU', Example: sampleSku, Notes: 'Mandatory for Goods Return' },
          { Column: 'Qty', Required: 'Conditional', Format: 'Positive Integer', Example: '2', Notes: 'Mandatory for Goods Return (increases stock)' },
          { Column: 'Amount', Required: 'Conditional', Format: 'Decimal', Example: '2500', Notes: 'Taxable amount for Financial Adjustment' },
          { Column: 'Reason', Required: 'Yes', Format: 'Text', Example: 'Price rebate / goods return', Notes: 'Mandatory audit reason' },
        ]}
        validationRules={[
          'Customer Code must exist in Customers master.',
          'Type must be either "Goods Return" or "Financial Adjustment".',
          'Goods Return notes require a valid Product SKU and Qty > 0 (and automatically increase stock).',
          'Financial Adjustment notes require Amount > 0 and never alter inventory.',
          'Date must be formatted YYYY-MM-DD and Reason cannot be blank.',
        ]}
        validateRows={(rows) =>
          rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const date = String(raw['Date'] || today).trim() || today
            const custCode = String(raw['Customer Code'] || '').trim()
            const kindRaw = String(raw['Type'] || 'Financial Adjustment').trim()
            const reason = String(raw['Reason'] || '').trim()
            const cust = customerByCode.get(custCode.toLowerCase())
            if (!cust || !reason || !IS_ISO_DATE.test(date)) {
              return { rowNumber, raw, status: 'invalid', reason: !cust ? `Customer "${custCode}" not found` : !reason ? 'Reason is required' : `Invalid date "${date}"`, summaryLabel: custCode }
            }
            const isReturn = kindRaw.toLowerCase() === 'goods return'
            if (isReturn) {
              const sku = String(raw['SKU'] || '').trim()
              const qty = Number(raw['Qty'] || 0)
              const prod = productBySku.get(sku.toLowerCase())
              if (!prod || !(qty > 0)) {
                return { rowNumber, raw, status: 'invalid', reason: 'Goods Return requires valid SKU & Qty > 0', summaryLabel: `${custCode} • ${sku}` }
              }
              const line = calculateLineItem({ id: `CN-IMP-${rowNumber}`, product: prod, qty }, state.companySettings.stateCode, cust.stateCode)
              return {
                rowNumber,
                raw,
                status: 'valid',
                summaryLabel: `${cust.name} • Goods Return (${prod.sku} × ${qty})`,
                parsed: {
                  date,
                  customerId: cust.id,
                  noteKind: 'Goods Return',
                  affectsInventory: true,
                  items: [line],
                  taxableAmount: line.taxableAmount,
                  cgstTotal: line.cgstAmount,
                  sgstTotal: line.sgstAmount,
                  igstTotal: line.igstAmount,
                  totalAmount: Math.round(line.totalAmount),
                  reason,
                },
              }
            }
            const amount = Number(raw['Amount'] || 0)
            if (!(amount > 0)) {
              return { rowNumber, raw, status: 'invalid', reason: 'Financial Adjustment requires Amount > 0', summaryLabel: custCode }
            }
            const gst = calculateGST(amount, 12, state.companySettings.stateCode, cust.stateCode)
            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${cust.name} • Financial Adjustment`,
              parsed: {
                date,
                customerId: cust.id,
                noteKind: 'Financial Adjustment',
                affectsInventory: false,
                taxableAmount: round2(amount),
                cgstTotal: gst.cgst,
                sgstTotal: gst.sgst,
                igstTotal: gst.igst,
                totalAmount: Math.round(amount + gst.totalTax),
                reason,
              },
            }
          })
        }
        onConfirmImport={(items, onFailed) => importCreditNotes(items, onFailed)}
      />
    )
  }

  if (moduleSlug === 'debitNotes') {
    const sampleVendor = state.suppliers[0]?.code || 'S-2001'
    const sampleSku = state.products[0]?.sku || 'FDS-IMP-001'
    return (
      <ThreeStepImportPage<{
        date: string
        vendorId: string
        noteKind: DebitNote['noteKind']
        affectsInventory: boolean
        items?: LineItemBase[]
        taxableAmount: number
        cgstTotal: number
        sgstTotal: number
        igstTotal: number
        totalAmount: number
        reason: string
      }>
        sectionLabel="Operations"
        backLabel="Debit Note"
        backPath="/debit-notes"
        title="Import Debit Notes"
        subtitle="Bulk import vendor Debit Notes (Goods Return reduces stock; Financial Adjustment keeps stock unchanged)."
        importType="Debit Notes"
        moduleKey="debitNotes"
        templateFilename="fds-debit-notes-import-template"
        templateSampleRows={[
          { Date: today, 'Vendor Code': sampleVendor, Type: 'Goods Return', SKU: sampleSku, Qty: 2, Amount: 0, Reason: 'Damaged outer carton returned to vendor' },
        ]}
        instructionRows={[
          { Column: 'Date', Required: 'Yes', Format: 'YYYY-MM-DD', Example: today, Notes: 'Debit Note date' },
          { Column: 'Vendor Code', Required: 'Yes', Format: 'Text (Existing Code)', Example: sampleVendor, Notes: 'Must exist in Vendors master' },
          { Column: 'Type', Required: 'Yes', Format: 'Goods Return | Financial Adjustment', Example: 'Goods Return', Notes: 'Goods Return deducts stock' },
          { Column: 'SKU', Required: 'Conditional', Format: 'Existing SKU', Example: sampleSku, Notes: 'Mandatory for Goods Return' },
          { Column: 'Qty', Required: 'Conditional', Format: 'Positive Integer', Example: '2', Notes: 'Mandatory for Goods Return' },
          { Column: 'Amount', Required: 'Conditional', Format: 'Decimal', Example: '1800', Notes: 'Taxable amount for Financial Adjustment' },
          { Column: 'Reason', Required: 'Yes', Format: 'Text', Example: 'Purchase rate difference', Notes: 'Mandatory reason' },
        ]}
        validationRules={[
          'Vendor Code must exist in Vendors master.',
          'Type must be "Goods Return" or "Financial Adjustment".',
          'Goods Return notes require a valid Product SKU and Qty > 0 (and automatically reduce available stock).',
          'Financial Adjustment notes require Amount > 0 and leave inventory unchanged.',
          'Date must be YYYY-MM-DD and Reason must not be blank.',
        ]}
        validateRows={(rows) =>
          rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const date = String(raw['Date'] || today).trim() || today
            const vCode = String(raw['Vendor Code'] || '').trim()
            const kindRaw = String(raw['Type'] || 'Financial Adjustment').trim()
            const reason = String(raw['Reason'] || '').trim()
            const vendor = supplierByCode.get(vCode.toLowerCase())
            if (!vendor || !reason || !IS_ISO_DATE.test(date)) {
              return { rowNumber, raw, status: 'invalid', reason: !vendor ? `Vendor "${vCode}" not found` : !reason ? 'Reason is required' : `Invalid date "${date}"`, summaryLabel: vCode }
            }
            if (kindRaw.toLowerCase() === 'goods return') {
              const sku = String(raw['SKU'] || '').trim()
              const qty = Number(raw['Qty'] || 0)
              const prod = productBySku.get(sku.toLowerCase())
              if (!prod || !(qty > 0)) {
                return { rowNumber, raw, status: 'invalid', reason: 'Goods Return requires valid SKU & Qty > 0', summaryLabel: `${vCode} • ${sku}` }
              }
              const line = calculateLineItem({ id: `DN-IMP-${rowNumber}`, product: prod, qty, rate: prod.purchasePrice }, state.companySettings.stateCode, vendor.stateCode)
              return {
                rowNumber,
                raw,
                status: 'valid',
                summaryLabel: `${vendor.name} • Goods Return (${prod.sku} × ${qty})`,
                parsed: {
                  date,
                  vendorId: vendor.id,
                  noteKind: 'Goods Return',
                  affectsInventory: true,
                  items: [line],
                  taxableAmount: line.taxableAmount,
                  cgstTotal: line.cgstAmount,
                  sgstTotal: line.sgstAmount,
                  igstTotal: line.igstAmount,
                  totalAmount: Math.round(line.totalAmount),
                  reason,
                },
              }
            }
            const amount = Number(raw['Amount'] || 0)
            if (!(amount > 0)) return { rowNumber, raw, status: 'invalid', reason: 'Financial Adjustment requires Amount > 0', summaryLabel: vCode }
            const gst = calculateGST(amount, 12, state.companySettings.stateCode, vendor.stateCode)
            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${vendor.name} • Financial Adjustment`,
              parsed: {
                date,
                vendorId: vendor.id,
                noteKind: 'Financial Adjustment',
                affectsInventory: false,
                taxableAmount: round2(amount),
                cgstTotal: gst.cgst,
                sgstTotal: gst.sgst,
                igstTotal: gst.igst,
                totalAmount: Math.round(amount + gst.totalTax),
                reason,
              },
            }
          })
        }
        onConfirmImport={(items, onFailed) => importDebitNotes(items, onFailed)}
      />
    )
  }

  if (moduleSlug === 'products') {
    return (
      <ThreeStepImportPage<CatalogProductImportRow>
        sectionLabel="Inventory"
        backLabel="Products"
        backPath="/products"
        title="Import Products"
        subtitle="Bulk import product catalogs using your Group / Subgroup / Product sheet format. New Groups and Subgroups are created automatically with unique 5-character codes, and SKUs follow GROUPCODE-SUBGROUPCODE-PRODUCTNAME."
        importType="Products"
        moduleKey="products"
        templateFilename="fds-products-import-template"
        templateSampleRows={[
          {
            NO: 1,
            Group: 'AR SUBMERGED IMPLANT SYSTEMS',
            Subgroup: 'Non Micro Thread AR Fixture',
            'PRODUCT Name': 'ASTFA 3599S',
            'product Code': 'Group_code+subgroupcode+name',
            'HSN CODE': '90212900',
            GST: 0.05,
            UOM: 'PCS',
            'Purchase Price': 0,
            'Selling Price': 0,
            'Available Stock': 0,
          },
          {
            NO: 2,
            Group: 'SURGICAL INSTRUMENTS',
            Subgroup: 'SURGICAL KIT',
            'PRODUCT Name': 'SAMPLE KIT PRO',
            'product Code': 'Group_code+subgroupcode+name',
            'HSN CODE': '90212900',
            GST: 0.05,
            UOM: 'KIT',
            'Purchase Price': 0,
            'Selling Price': 0,
            'Available Stock': 0,
          },
        ]}
        instructionRows={[
          { Column: 'NO', Required: 'No', Format: 'Row Number', Example: '1', Notes: 'Optional serial number' },
          { Column: 'Group', Required: 'Yes', Format: 'Text (Alias: Product Group)', Example: 'AR SUBMERGED IMPLANT SYSTEMS', Notes: 'Auto-created with unique 5-char Group Code if new' },
          { Column: 'Subgroup', Required: 'Yes', Format: 'Text (Alias: Product Subgroup)', Example: 'Non Micro Thread AR Fixture', Notes: 'Auto-created under Group with unique 5-char Subgroup Code if new' },
          { Column: 'PRODUCT Name', Required: 'Yes', Format: 'Text (Alias: Product Name)', Example: 'ASTFA 3507S', Notes: 'Display catalog name; used in SKU formula' },
          { Column: 'product Code', Required: 'No', Format: 'Auto or Custom SKU', Example: 'Group_code+subgroupcode+name', Notes: 'Leave blank or formula placeholder to auto-generate GROUPCODE-SUBGROUPCODE-NAME' },
          { Column: 'HSN CODE', Required: 'No', Format: '8-digit HSN (Alias: HSN)', Example: '90212900', Notes: 'Defaults to 90212900' },
          { Column: 'GST', Required: 'No', Format: '0.05 / 5 / 5% (Alias: GST %)', Example: '0.05', Notes: 'Accepts decimals (0.05 = 5%) or percentages (0, 5, 12, 18, 28)' },
          { Column: 'UOM', Required: 'No', Format: 'PCS | BOX | SET | KIT | PACK', Example: 'PCS', Notes: 'Optional; defaults to PCS' },
          { Column: 'Purchase Price', Required: 'No', Format: 'Number >= 0', Example: '0', Notes: 'Optional; defaults to 0' },
          { Column: 'Selling Price', Required: 'No', Format: 'Number >= 0', Example: '0', Notes: 'Optional; defaults to 0' },
          { Column: 'MRP', Required: 'No', Format: 'Number >= 0', Example: '0', Notes: 'Optional; defaults to 0' },
          { Column: 'Available Stock', Required: 'No', Format: 'Integer >= 0', Example: '0', Notes: 'Optional opening stock; defaults to 0' },
        ]}
        validationRules={[
          'Group, Subgroup, and PRODUCT Name are required on every row (headers are case- and space-insensitive).',
          'New Groups automatically get a unique 5-character code; new (Group + Subgroup) pairs get a unique 5-character code.',
          'When product Code / SKU is blank or a formula placeholder (e.g. "Group_code+subgroupcode+name"), SKU is auto-built as GROUPCODE-SUBGROUPCODE-PRODUCTNAME.',
          'GST accepts decimal format (0.05 = 5%) or whole GST slab (0, 5, 12, 18, 28).',
          'Duplicate SKUs (already in catalog or repeated in the uploaded sheet) are flagged and skipped.',
          'Prices and stock are optional and default to 0 so you can import master catalogs first and price later.',
        ]}
        validateRows={(rows) => {
          const usedGroupCodes = new Set(state.productGroups.map((g) => g.code.toUpperCase()))
          const groupByName = new Map<string, { code: string; name: string; isNew: boolean }>()
          for (const g of state.productGroups) {
            groupByName.set(normalizeLookupKey(g.name), { code: g.code, name: normalizeLabel(g.name), isNew: false })
          }

          const usedSubgroupCodes = new Set(state.productSubgroups.map((s) => s.code.toUpperCase()))
          const subgroupByGroupAndName = new Map<string, { code: string; name: string; isNew: boolean }>()
          const groupNameById = new Map(state.productGroups.map((g) => [g.id, normalizeLookupKey(g.name)]))
          for (const s of state.productSubgroups) {
            const gKey = groupNameById.get(s.productGroupId)
            if (gKey) {
              subgroupByGroupAndName.set(`${gKey}|||${normalizeLookupKey(s.name)}`, {
                code: s.code,
                name: normalizeLabel(s.name),
                isNew: false,
              })
            }
          }

          const seenSkus = new Set<string>()
          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const groupName = normalizeLabel(getRowValue(raw, 'Group', 'Product Group'))
            const subgroupName = normalizeLabel(getRowValue(raw, 'Subgroup', 'Product Subgroup'))
            const name = normalizeLabel(getRowValue(raw, 'PRODUCT Name', 'Product Name', 'Name'))
            const rawCode = getRowValue(raw, 'product Code', 'Product Code', 'SKU')
            const hsnCode = normalizeLabel(getRowValue(raw, 'HSN CODE', 'HSN Code', 'HSN')) || '90212900'
            const gstRaw = getRowValue(raw, 'GST', 'GST %', 'GST Rate')
            const gstParsed = parseGstRate(gstRaw, 5)
            const purchasePrice = Number(getRowValue(raw, 'Purchase Price') || 0)
            const sellingPrice = Number(getRowValue(raw, 'Selling Price') || 0)
            const mrp = Number(getRowValue(raw, 'MRP') || 0)
            const stock = Number(getRowValue(raw, 'Available Stock', 'Stock') || 0)
            const brand = normalizeLabel(getRowValue(raw, 'Brand')) || 'Fredna Dental'
            const description = normalizeLabel(getRowValue(raw, 'Description')) || undefined

            if (!groupName || !subgroupName || !name) {
              return {
                rowNumber,
                raw,
                status: 'invalid',
                reason: 'Group, Subgroup, and PRODUCT Name are required',
                summaryLabel: name || subgroupName || groupName || `Row ${rowNumber}`,
              }
            }
            if (!gstParsed.valid) {
              return {
                rowNumber,
                raw,
                status: 'invalid',
                reason: `Invalid GST "${String(gstRaw)}" (expected 0/5/12/18/28 or 0.05/0.12/0.18/0.28)`,
                summaryLabel: `${groupName} / ${name}`,
              }
            }
            if (
              Number.isNaN(purchasePrice) || purchasePrice < 0 ||
              Number.isNaN(sellingPrice) || sellingPrice < 0 ||
              Number.isNaN(mrp) || mrp < 0 ||
              Number.isNaN(stock) || stock < 0
            ) {
              return {
                rowNumber,
                raw,
                status: 'invalid',
                reason: 'Prices and stock must be valid numbers >= 0',
                summaryLabel: `${groupName} / ${name}`,
              }
            }

            const gKey = normalizeLookupKey(groupName)
            let grp = groupByName.get(gKey)
            if (!grp) {
              const code = generateUniqueCode5(groupName, usedGroupCodes, '', true)
              usedGroupCodes.add(code)
              grp = { code, name: groupName, isNew: true }
              groupByName.set(gKey, grp)
            }

            const sgKey = `${gKey}|||${normalizeLookupKey(subgroupName)}`
            let sub = subgroupByGroupAndName.get(sgKey)
            if (!sub) {
              const code = generateUniqueCode5(subgroupName, usedSubgroupCodes, grp.code, false)
              usedSubgroupCodes.add(code)
              sub = { code, name: subgroupName, isNew: true }
              subgroupByGroupAndName.set(sgKey, sub)
            }

            const sku = isSkuFormulaPlaceholder(rawCode)
              ? buildProductSku(grp.code, sub.code, name)
              : normalizeLabel(rawCode).toUpperCase()

            if (productBySku.has(sku.toLowerCase()) || seenSkus.has(sku.toLowerCase())) {
              return {
                rowNumber,
                raw,
                status: 'duplicate',
                reason: `Duplicate SKU "${sku}"`,
                summaryLabel: `${sku} — ${name}`,
              }
            }
            seenSkus.add(sku.toLowerCase())

            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${sku} — ${name} (GST ${gstParsed.rate}%)`,
              parsed: {
                sku,
                name,
                groupName: grp.name,
                groupCode: grp.code,
                subgroupName: sub.name,
                subgroupCode: sub.code,
                brand,
                hsnCode,
                gstRate: gstParsed.rate,
                uom: parseUom(getRowValue(raw, 'UOM'), 'PCS'),
                purchasePrice,
                sellingPrice,
                mrp,
                minStockLevel: 0,
                currentStock: stock,
                description,
                isNewGroup: grp.isNew,
                isNewSubgroup: sub.isNew,
              },
            }
          })
        }}
        renderValidationSummary={(validated) => {
          const newGroups = new Map<string, string>()
          const newSubs = new Map<string, string>()
          for (const r of validated) {
            if (r.status !== 'valid' || !r.parsed) continue
            if (r.parsed.isNewGroup) newGroups.set(r.parsed.groupCode, r.parsed.groupName)
            if (r.parsed.isNewSubgroup) newSubs.set(r.parsed.subgroupCode, `${r.parsed.groupCode} / ${r.parsed.subgroupName}`)
          }
          if (newGroups.size === 0 && newSubs.size === 0) return null
          return (
            <div className="space-y-1.5 border-t border-slate-200 pt-2 text-[11px] text-slate-700">
              <div className="flex flex-wrap gap-3 font-medium">
                <span className="text-blue-700">New Groups to Create: {newGroups.size}</span>
                <span className="text-indigo-700">New Subgroups to Create: {newSubs.size}</span>
              </div>
              {newGroups.size > 0 && (
                <div className="max-h-16 overflow-y-auto text-slate-600">
                  {[...newGroups.entries()].slice(0, 6).map(([code, name]) => (
                    <div key={code}>
                      <span className="font-mono font-semibold text-navy-900">{code}</span> — {name}
                    </div>
                  ))}
                  {newGroups.size > 6 && <div>+ {newGroups.size - 6} more groups</div>}
                </div>
              )}
              {newSubs.size > 0 && (
                <div className="max-h-16 overflow-y-auto text-slate-600">
                  {[...newSubs.entries()].slice(0, 6).map(([code, label]) => (
                    <div key={code}>
                      <span className="font-mono font-semibold text-navy-900">{code}</span> — {label}
                    </div>
                  ))}
                  {newSubs.size > 6 && <div>+ {newSubs.size - 6} more subgroups</div>}
                </div>
              )}
            </div>
          )
        }}
        onConfirmImport={(items) => importCatalogProducts(items)}
      />
    )
  }

  if (moduleSlug === 'customers') {
    const validCustomerTypes = new Set<string>([
      'Dental Clinic',
      'Dentist',
      'Hospital',
      'Dealer',
      'Distributor',
      'Retail Customer',
    ])

    const getNextCustomerCode = (reserved: Set<string>, startNum: number): { code: string; nextNum: number } => {
      let n = startNum
      while (reserved.has(`c-${n}`)) {
        n += 1
      }
      const code = `C-${n}`
      reserved.add(code.toLowerCase())
      return { code, nextNum: n + 1 }
    }

    return (
      <ThreeStepImportPage<Omit<Customer, 'id'>>
        sectionLabel="Masters"
        backLabel="Customers"
        backPath="/customers"
        title="Import Customers"
        subtitle="Bulk create or update Dental Clinics, Hospitals, and Dealers using the 3-step template and validation workflow."
        importType="Customers"
        moduleKey="customers"
        templateFilename="fds-customers-import-template"
        templateSampleRows={[
          {
            Code: '',
            'Customer Name': 'Kothrud Implant & Dental Care',
            Type: 'Dental Clinic',
            GSTIN: '27AABCK5511A1Z4',
            'Contact Person': 'Dr. Nikhil Joshi',
            Phone: '+91 98230 11223',
            Email: 'desk@kothruddental.demo',
            City: 'Pune',
            State: 'Maharashtra',
            'State Code': '27',
            Address: 'Paud Road, Kothrud, Pune - 411038',
            'Opening Balance': 0,
          },
        ]}
        instructionRows={[
          { Column: 'Code', Required: 'No', Format: 'Blank (auto) or Customer Code', Example: 'C-1001', Notes: 'Leave blank to auto-generate a new code. If an existing Code is entered, that customer will be updated.' },
          { Column: 'Customer Name', Required: 'Yes (new)', Format: 'Text', Example: 'Kothrud Implant & Dental Care', Notes: 'Required for new customers; optional when updating by existing Code' },
          { Column: 'Type', Required: 'No', Format: 'Dental Clinic | Dentist | Hospital | Dealer | Distributor | Retail Customer', Example: 'Dental Clinic', Notes: 'Defaults to Dental Clinic for new customers (preserves existing on update if blank)' },
          { Column: 'GSTIN', Required: 'No', Format: '15-char GSTIN', Example: '27AABCK5511A1Z4', Notes: 'Optional for unregistered parties' },
          { Column: 'Contact Person', Required: 'No', Format: 'Text', Example: 'Dr. Nikhil Joshi', Notes: 'Doctor / Purchase head' },
          { Column: 'Phone', Required: 'No', Format: 'Phone String', Example: '+91 98230 11223', Notes: 'Mobile / clinic phone' },
          { Column: 'Email', Required: 'No', Format: 'Email', Example: 'desk@kothruddental.demo', Notes: 'Clinic / accounts email' },
          { Column: 'City', Required: 'No', Format: 'Text', Example: 'Pune', Notes: 'City name' },
          { Column: 'State', Required: 'No', Format: 'Text', Example: 'Maharashtra', Notes: 'State name' },
          { Column: 'State Code', Required: 'No', Format: '2-digit Code', Example: '27', Notes: 'Drives CGST/SGST vs IGST' },
          { Column: 'Address', Required: 'No', Format: 'Text', Example: 'Paud Road, Kothrud, Pune - 411038', Notes: 'Billing and shipping address' },
          { Column: 'Opening Balance', Required: 'No', Format: 'Number >= 0', Example: '0', Notes: 'Opening receivable balance' },
        ]}
        validationRules={[
          'If Code is blank, the system automatically generates the next unique Customer Code (e.g. C-1002).',
          'If Code matches an existing customer, that customer is updated instead of creating a duplicate (blank cells preserve existing values).',
          'Duplicate Codes repeated within the same uploaded workbook are flagged and skipped.',
          'Customer Name is mandatory for new customers.',
          'State Code defaults to 27 (Maharashtra) for new customers if omitted.',
          'Opening Balance must be numeric and non-negative.',
        ]}
        validateRows={(rows) => {
          const reservedCodes = new Set<string>()
          let maxCodeNum = 1000
          const recordMaxNum = (val: string) => {
            const match = val.match(/^C-(\d+)$/i)
            if (match) {
              const num = Number(match[1])
              if (!Number.isNaN(num) && num > maxCodeNum) maxCodeNum = num
            }
          }

          for (const c of state.customers) {
            const k = c.code.trim().toLowerCase()
            if (k) {
              reservedCodes.add(k)
              recordMaxNum(c.code.trim())
            }
          }
          for (const raw of rows) {
            const explicit = String(getRowValue(raw, 'Code', 'Customer Code') ?? '').trim()
            if (explicit) {
              reservedCodes.add(explicit.toLowerCase())
              recordMaxNum(explicit)
            }
          }

          let nextAutoNum = maxCodeNum + 1
          const seen = new Set<string>()

          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const rawCode = String(getRowValue(raw, 'Code', 'Customer Code') ?? '').trim()
            const rawName = String(getRowValue(raw, 'Customer Name', 'Name') ?? '').trim()
            const existing = rawCode ? customerByCode.get(rawCode.toLowerCase()) : undefined

            let code = rawCode
            let isAutoCode = false
            if (!code) {
              const generated = getNextCustomerCode(reservedCodes, nextAutoNum)
              code = generated.code
              nextAutoNum = generated.nextNum
              isAutoCode = true
            } else if (existing) {
              code = existing.code
            }

            const name = rawName || existing?.name || ''
            if (!name) {
              return {
                rowNumber,
                raw,
                status: 'invalid',
                reason: 'Customer Name is required for new customers',
                summaryLabel: isAutoCode ? `${code} (Auto)` : code,
              }
            }

            if (seen.has(code.toLowerCase())) {
              return {
                rowNumber,
                raw,
                status: 'duplicate',
                reason: `Duplicate Customer Code "${code}" in uploaded workbook`,
                summaryLabel: `${code} — ${name}`,
              }
            }

            const rawType = String(getRowValue(raw, 'Type') ?? '').trim()
            if (rawType && !validCustomerTypes.has(rawType)) {
              return {
                rowNumber,
                raw,
                status: 'invalid',
                reason: `Invalid Customer Type "${rawType}"`,
                summaryLabel: `${code} — ${name}`,
              }
            }

            const rawOpeningBalance = String(getRowValue(raw, 'Opening Balance') ?? '').trim()
            let openingBalance = existing ? existing.openingBalance : 0
            if (rawOpeningBalance !== '') {
              const parsedBal = Number(rawOpeningBalance)
              if (Number.isNaN(parsedBal) || parsedBal < 0) {
                return {
                  rowNumber,
                  raw,
                  status: 'invalid',
                  reason: 'Opening Balance must be a non-negative number',
                  summaryLabel: `${code} — ${name}`,
                }
              }
              openingBalance = parsedBal
            }

            seen.add(code.toLowerCase())

            const rawGstin = String(getRowValue(raw, 'GSTIN') ?? '').trim()
            const rawContact = String(getRowValue(raw, 'Contact Person') ?? '').trim()
            const rawPhone = String(getRowValue(raw, 'Phone') ?? '').trim()
            const rawEmail = String(getRowValue(raw, 'Email') ?? '').trim()
            const rawCity = String(getRowValue(raw, 'City') ?? '').trim()
            const rawState = String(getRowValue(raw, 'State') ?? '').trim()
            const rawStateCode = String(getRowValue(raw, 'State Code') ?? '').trim()
            const rawAddress = String(getRowValue(raw, 'Address') ?? '').trim()

            const city = rawCity || existing?.city || 'Mumbai'
            const stateName = rawState || existing?.state || 'Maharashtra'
            const defaultAddr = `${city}, ${stateName}`

            const summaryLabel = existing
              ? `${code} — ${name} (Update Existing)`
              : isAutoCode
                ? `${code} (Auto) — ${name}`
                : `${code} — ${name}`

            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel,
              parsed: {
                code,
                name,
                type: (rawType ? (rawType as CustomerType) : existing?.type) || 'Dental Clinic',
                gstin: rawGstin !== '' ? rawGstin : (existing?.gstin || ''),
                contactPerson: rawContact !== '' ? rawContact : (existing?.contactPerson || 'Doctor'),
                phone: rawPhone !== '' ? rawPhone : (existing?.phone || '+91 98200 00000'),
                email: rawEmail !== '' ? rawEmail : (existing?.email || 'clinic@fredna.demo'),
                billingAddress: rawAddress !== '' ? rawAddress : (existing?.billingAddress || defaultAddr),
                shippingAddress: rawAddress !== '' ? rawAddress : (existing?.shippingAddress || defaultAddr),
                city,
                state: stateName,
                stateCode: rawStateCode !== '' ? rawStateCode.padStart(2, '0') : (existing?.stateCode || '27'),
                creditLimit: existing ? existing.creditLimit : 400000,
                creditDays: existing ? existing.creditDays : 30,
                openingBalance,
                salesperson: existing ? existing.salesperson : 'Rohan Deshpande',
                status: existing ? existing.status : 'Active',
              },
            }
          })
        }}
        renderValidationSummary={(validated) => {
          let newCount = 0
          let autoCodeCount = 0
          let updateCount = 0
          for (const r of validated) {
            if (r.status !== 'valid') continue
            if (r.summaryLabel.includes('(Update Existing)')) updateCount += 1
            else {
              newCount += 1
              if (r.summaryLabel.includes('(Auto)')) autoCodeCount += 1
            }
          }
          if (newCount === 0 && updateCount === 0) return null
          return (
            <div className="flex flex-wrap gap-4 border-t border-slate-200 pt-2 text-[11px] font-medium text-slate-700">
              <span className="text-emerald-700">
                New Customers to Create: {newCount}
                {autoCodeCount > 0 ? ` (${autoCodeCount} auto-coded)` : ''}
              </span>
              <span className="text-blue-700">
                Existing Customers to Update: {updateCount}
              </span>
            </div>
          )
        }}
        onConfirmImport={(items) => importCustomers(items)}
      />
    )
  }

  if (moduleSlug === 'vendors') {
    return (
      <ThreeStepImportPage<Omit<Supplier, 'id'>>
        sectionLabel="Masters"
        backLabel="Vendors"
        backPath="/vendors"
        title="Import Vendors"
        subtitle="Bulk import suppliers and manufacturers with GSTIN and state codes."
        importType="Vendors"
        moduleKey="vendors"
        templateFilename="fds-vendors-import-template"
        templateSampleRows={[
          {
            Code: `S-${2050 + state.suppliers.length}`,
            'Vendor Name': 'BioMed Titanium Components Pvt. Ltd.',
            GSTIN: '24AABCB2211C1Z8',
            'Contact Person': 'Sandeep Mehta',
            Phone: '+91 98250 11220',
            Email: 'dispatch@biomedti.demo',
            City: 'Ahmedabad',
            State: 'Gujarat',
            'State Code': '24',
            'Category Focus': 'Dental Implants',
          },
        ]}
        instructionRows={[
          { Column: 'Code', Required: 'Yes', Format: 'Unique Vendor Code', Example: 'S-2050', Notes: 'Must be unique across Vendors' },
          { Column: 'Vendor Name', Required: 'Yes', Format: 'Text', Example: 'BioMed Titanium Pvt. Ltd.', Notes: 'Supplier legal/trade name' },
          { Column: 'GSTIN', Required: 'No', Format: '15-char GSTIN', Example: '24AABCB2211C1Z8', Notes: 'Vendor GST registration' },
          { Column: 'Contact Person', Required: 'No', Format: 'Text', Example: 'Sandeep Mehta', Notes: 'Account contact' },
          { Column: 'Phone', Required: 'No', Format: 'Text', Example: '+91 98250 11220', Notes: 'Vendor phone' },
          { Column: 'City', Required: 'No', Format: 'Text', Example: 'Ahmedabad', Notes: 'City' },
          { Column: 'State Code', Required: 'No', Format: '2-digit Code', Example: '24', Notes: 'Used for Purchase GST calculation' },
        ]}
        validationRules={[
          'Vendor Code and Vendor Name are required.',
          'Duplicate Vendor Codes against existing Vendors or current sheet rows are rejected.',
          'State Code must be a valid 2-digit GST state code (defaults to 27).',
        ]}
        validateRows={(rows) => {
          const seen = new Set<string>()
          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const code = String(raw['Code'] || `S-IMP-${rowNumber}`).trim()
            const name = String(raw['Vendor Name'] || '').trim()
            if (!name) return { rowNumber, raw, status: 'invalid', reason: 'Vendor Name is required', summaryLabel: code }
            if (supplierByCode.has(code.toLowerCase()) || seen.has(code.toLowerCase())) {
              return { rowNumber, raw, status: 'duplicate', reason: `Duplicate Vendor Code "${code}"`, summaryLabel: `${code} — ${name}` }
            }
            seen.add(code.toLowerCase())
            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${code} — ${name}`,
              parsed: {
                code,
                name,
                gstin: String(raw['GSTIN'] || ''),
                contactPerson: String(raw['Contact Person'] || 'Account Manager'),
                phone: String(raw['Phone'] || '+91 98200 00000'),
                email: String(raw['Email'] || 'vendor@fredna.demo'),
                address: `${String(raw['City'] || 'Mumbai')}, ${String(raw['State'] || 'Maharashtra')}`,
                city: String(raw['City'] || 'Mumbai'),
                state: String(raw['State'] || 'Maharashtra'),
                stateCode: String(raw['State Code'] || '27').padStart(2, '0'),
                paymentTerms: 'Net 30 Days',
                openingBalance: 0,
                categoryFocus: String(raw['Category Focus'] || 'Dental Supplies'),
                status: 'Active',
              },
            }
          })
        }}
        onConfirmImport={(items) => importSuppliers(items)}
      />
    )
  }

  if (moduleSlug === 'productGroups') {
    return (
      <ThreeStepImportPage<Omit<ProductGroup, 'id'>>
        sectionLabel="Masters"
        backLabel="Product Group"
        backPath="/product-groups"
        title="Import Product Groups"
        subtitle="Bulk import top-level dental product groups."
        importType="Product Groups"
        moduleKey="productGroups"
        templateFilename="fds-product-groups-template"
        templateSampleRows={[
          { Code: `GRP-0${state.productGroups.length + 1}`, 'Group Name': 'Prosthetic Accessories', Description: 'Titanium screws, sleeves & drivers' },
        ]}
        instructionRows={[
          { Column: 'Code', Required: 'Yes', Format: 'Unique Code', Example: 'GRP-06', Notes: 'Group code' },
          { Column: 'Group Name', Required: 'Yes', Format: 'Unique Name', Example: 'Prosthetic Accessories', Notes: 'Unique Product Group name' },
          { Column: 'Description', Required: 'No', Format: 'Text', Example: 'Titanium sleeves & screws', Notes: 'Optional summary' },
        ]}
        validationRules={[
          'Group Name is mandatory and cannot match an existing Product Group.',
          'Duplicate group names within the upload file are flagged.',
        ]}
        validateRows={(rows) => {
          const existing = new Set(state.productGroups.map((g) => g.name.toLowerCase()))
          const seen = new Set<string>()
          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const code = String(raw['Code'] || `GRP-IMP-${rowNumber}`).trim()
            const name = String(raw['Group Name'] || '').trim()
            if (!name) return { rowNumber, raw, status: 'invalid', reason: 'Group Name is required', summaryLabel: code }
            if (existing.has(name.toLowerCase()) || seen.has(name.toLowerCase())) {
              return { rowNumber, raw, status: 'duplicate', reason: `Product Group "${name}" already exists`, summaryLabel: name }
            }
            seen.add(name.toLowerCase())
            return { rowNumber, raw, status: 'valid', summaryLabel: `${code} — ${name}`, parsed: { code, name, description: String(raw['Description'] || ''), status: 'Active' } }
          })
        }}
        onConfirmImport={(items) => importProductGroups(items)}
      />
    )
  }

  if (moduleSlug === 'productSubgroups') {
    return (
      <ThreeStepImportPage<Omit<ProductSubgroup, 'id'>>
        sectionLabel="Masters"
        backLabel="Product Subgroup"
        backPath="/product-subgroups"
        title="Import Product Subgroups"
        subtitle="Bulk import subgroups linked to existing parent Product Groups."
        importType="Product Subgroups"
        moduleKey="productSubgroups"
        templateFilename="fds-product-subgroups-template"
        templateSampleRows={[
          { Code: `SUB-0${state.productSubgroups.length + 1}`, 'Subgroup Name': 'Guided Sleeves & Pins', 'Parent Product Group': state.productGroups[0]?.name || 'Dental Implants', Description: 'Titanium guide sleeves' },
        ]}
        instructionRows={[
          { Column: 'Code', Required: 'Yes', Format: 'Unique Code', Example: 'SUB-08', Notes: 'Subgroup code' },
          { Column: 'Subgroup Name', Required: 'Yes', Format: 'Unique Name', Example: 'Guided Sleeves & Pins', Notes: 'Must be unique' },
          { Column: 'Parent Product Group', Required: 'Yes', Format: 'Existing Group Name', Example: 'Dental Implants', Notes: 'Must exist in Product Groups master' },
          { Column: 'Description', Required: 'No', Format: 'Text', Example: 'Sleeves & fixation pins', Notes: 'Optional description' },
        ]}
        validationRules={[
          'Subgroup Name and Parent Product Group are mandatory.',
          'Parent Product Group must match an active group in Product Group master.',
          'Duplicate Subgroup names are rejected.',
        ]}
        validateRows={(rows) => {
          const existing = new Set(state.productSubgroups.map((s) => s.name.toLowerCase()))
          const seen = new Set<string>()
          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const code = String(raw['Code'] || `SUB-IMP-${rowNumber}`).trim()
            const name = String(raw['Subgroup Name'] || '').trim()
            const parentName = String(raw['Parent Product Group'] || '').trim()
            const parent = state.productGroups.find((g) => g.name.toLowerCase() === parentName.toLowerCase())
            if (!name || !parent) {
              return { rowNumber, raw, status: 'invalid', reason: !name ? 'Subgroup Name required' : `Parent Product Group "${parentName}" not found`, summaryLabel: `${name || code}` }
            }
            if (existing.has(name.toLowerCase()) || seen.has(name.toLowerCase())) {
              return { rowNumber, raw, status: 'duplicate', reason: `Subgroup "${name}" already exists`, summaryLabel: name }
            }
            seen.add(name.toLowerCase())
            return { rowNumber, raw, status: 'valid', summaryLabel: `${code} — ${name} (${parent.name})`, parsed: { code, name, productGroupId: parent.id, description: String(raw['Description'] || ''), status: 'Active' } }
          })
        }}
        onConfirmImport={(items) => importProductSubgroups(items)}
      />
    )
  }

  if (moduleSlug === 'surgicalGuideProducts') {
    return (
      <ThreeStepImportPage<Omit<SurgicalGuideProduct, 'id'>>
        sectionLabel="Masters"
        backLabel="Surgical Guide Products"
        backPath="/surgical-guide-products"
        title="Import Surgical Guide Products"
        subtitle="Bulk import Surgical Guide clinical product descriptions, HSN codes, and default amounts."
        importType="Surgical Guide Products"
        moduleKey="surgicalGuideProducts"
        templateFilename="fds-surgical-guide-products-template"
        templateSampleRows={[
          { 'Product Code': `SGP-0${state.surgicalGuideProducts.length + 1}`, 'Product Name': 'Dual Arch Full-Guided Prosthetic Kit', 'HSN Code': '90211000', 'Default Amount': 16500, 'GST %': 12 },
        ]}
        instructionRows={[
          { Column: 'Product Code', Required: 'Yes', Format: 'Unique Code', Example: 'SGP-007', Notes: 'Unique code for Surgical Guide product' },
          { Column: 'Product Name', Required: 'Yes', Format: 'Text', Example: 'Dual Arch Full-Guided Kit', Notes: 'Populates Product Description on Surgical Guide creation' },
          { Column: 'HSN Code', Required: 'Yes', Format: '8-digit HSN', Example: '90211000', Notes: 'Auto-populated on Surgical Guide form' },
          { Column: 'Default Amount', Required: 'No', Format: 'Decimal >= 0', Example: '16500', Notes: 'Suggested clinical charge' },
          { Column: 'GST %', Required: 'No', Format: '0 | 5 | 12 | 18 | 28', Example: '12', Notes: 'Defaults to 12%' },
        ]}
        validationRules={[
          'Product Code, Product Name, and HSN Code are mandatory.',
          'Product Code cannot duplicate existing Surgical Guide Products.',
          'Default Amount must be non-negative.',
        ]}
        validateRows={(rows) => {
          const existing = new Set(state.surgicalGuideProducts.map((p) => p.code.toLowerCase()))
          const seen = new Set<string>()
          const validGsts = new Set([0, 5, 12, 18, 28])
          return rows.map((raw, idx) => {
            const rowNumber = idx + 2
            const code = String(raw['Product Code'] || '').trim()
            const name = String(raw['Product Name'] || '').trim()
            const hsnCode = String(raw['HSN Code'] || '90211000').trim()
            const defaultAmount = Number(raw['Default Amount'] || 0)
            if (!code || !name || !hsnCode) {
              return { rowNumber, raw, status: 'invalid', reason: 'Product Code, Product Name, and HSN Code are required', summaryLabel: code || name }
            }
            if (existing.has(code.toLowerCase()) || seen.has(code.toLowerCase())) {
              return { rowNumber, raw, status: 'duplicate', reason: `Duplicate Product Code "${code}"`, summaryLabel: `${code} — ${name}` }
            }
            if (Number.isNaN(defaultAmount) || defaultAmount < 0) {
              return { rowNumber, raw, status: 'invalid', reason: 'Default Amount must be >= 0', summaryLabel: `${code} — ${name}` }
            }
            seen.add(code.toLowerCase())
            const gstRaw = Number(raw['GST %'] ?? 12)
            return {
              rowNumber,
              raw,
              status: 'valid',
              summaryLabel: `${code} — ${name} (HSN ${hsnCode})`,
              parsed: {
                code,
                name,
                hsnCode,
                gstRate: (validGsts.has(gstRaw) ? gstRaw : 12) as GSTRate,
                defaultAmount,
                status: 'Active',
              },
            }
          })
        }}
        onConfirmImport={(items) => importSurgicalGuideProducts(items)}
      />
    )
  }

  if (moduleSlug !== 'surgicalGuides') {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-600">
        Unknown import module: <strong>{moduleSlug}</strong>
      </div>
    )
  }

  const sampleCust = state.customers[0]?.code || 'C-1001'
  const sampleSgp = state.surgicalGuideProducts[0]
  return (
    <ThreeStepImportPage<
      Omit<
        SurgicalGuideOrder,
        'id' | 'guideNumber' | 'taxableAmount' | 'cgstTotal' | 'sgstTotal' | 'igstTotal' | 'roundOff' | 'grandTotal' | 'orderStatus'
      >
    >
      sectionLabel="Operations"
      backLabel="Surgical Guide"
      backPath="/surgical-guides"
      title="Import Surgical Guides"
      subtitle="Bulk import Surgical Guide orders into SG-0001 numbering series linked to Surgical Guide Products master."
      importType="Surgical Guides"
      moduleKey="surgicalGuides"
      templateFilename="fds-surgical-guides-import-template"
      templateSampleRows={[
        {
          Date: today,
          'Customer Code': sampleCust,
          'Product Code': sampleSgp?.code || 'SGP-001',
          'HSN Code': sampleSgp?.hsnCode || '90211000',
          Amount: sampleSgp?.defaultAmount || 5500,
          'Courier Charges': 250,
          'Patient Name': 'Mrs. Kavita Rao',
          'Doctor Name': 'Dr. Anita Kulkarni',
          'Scan Ref': 'CBCT-STL-908',
        },
      ]}
      instructionRows={[
        { Column: 'Date', Required: 'Yes', Format: 'YYYY-MM-DD', Example: today, Notes: 'Surgical guide case date' },
        { Column: 'Customer Code', Required: 'Yes', Format: 'Existing Customer Code', Example: sampleCust, Notes: 'Must exist in Customers master' },
        { Column: 'Product Code', Required: 'Yes', Format: 'Existing SGP Code', Example: sampleSgp?.code || 'SGP-001', Notes: 'Must exist in Surgical Guide Products master' },
        { Column: 'HSN Code', Required: 'No', Format: 'HSN Code', Example: '90211000', Notes: 'Defaults to selected Surgical Guide Product HSN' },
        { Column: 'Amount', Required: 'Yes', Format: 'Number > 0', Example: '5500', Notes: 'Base guide fee' },
        { Column: 'Courier Charges', Required: 'No', Format: 'Number >= 0', Example: '250', Notes: 'Added to Amount for Total Taxable' },
        { Column: 'Patient Name', Required: 'No', Format: 'Text', Example: 'Mrs. Kavita Rao', Notes: 'Optional patient label' },
        { Column: 'Doctor Name', Required: 'No', Format: 'Text', Example: 'Dr. Anita Kulkarni', Notes: 'Optional prescribing doctor' },
      ]}
      validationRules={[
        'Customer Code must match an active record in Customers master.',
        'Product Code must match a record in Surgical Guide Products master.',
        'Date must follow YYYY-MM-DD format.',
        'Amount must be a valid number greater than 0 and Courier Charges must be >= 0.',
        'Duplicate Scan Ref values (already in database or repeated in the uploaded sheet) are flagged as DUPLICATE and blocked from import.',
        'Duplicate entries with identical Date + Customer + Product + Patient Name + Amount are flagged as DUPLICATE and blocked from import.',
        'Each valid imported Surgical Guide receives a unique SG-xxxx number in Draft status.',
      ]}
      validateRows={(rows) => {
        const sgpByCode = new Map(state.surgicalGuideProducts.map((p) => [p.code.toLowerCase(), p]))
        const existingScanRefs = new Set(
          state.surgicalGuides
            .map((g) => (g.scanReference || '').trim().toLowerCase())
            .filter(Boolean)
        )
        const existingCompositeKeys = new Set(
          state.surgicalGuides.map((g) =>
            [
              g.orderDate,
              g.customerId,
              g.surgicalGuideProductId || '',
              (g.patientName || '').trim().toLowerCase(),
              Number(g.amount || 0).toFixed(2),
            ].join('|')
          )
        )
        const seenScanRefs = new Set<string>()
        const seenCompositeKeys = new Set<string>()

        return rows.map((raw, idx) => {
          const rowNumber = idx + 2
          const date = String(raw['Date'] || '').trim()
          const custCode = String(raw['Customer Code'] || '').trim()
          const sgpCode = String(raw['Product Code'] || '').trim()
          const cust = customerByCode.get(custCode.toLowerCase())
          const sgp = sgpByCode.get(sgpCode.toLowerCase())
          const rawAmt = raw['Amount']
          const rawCourier = raw['Courier Charges']
          const amount =
            rawAmt === '' || rawAmt === undefined || rawAmt === null
              ? Number(sgp?.defaultAmount ?? 0)
              : Number(rawAmt)
          const courierCharges =
            rawCourier === '' || rawCourier === undefined || rawCourier === null
              ? 0
              : Number(rawCourier)
          const patientName = String(raw['Patient Name'] || '').trim()
          const doctorName = String(raw['Doctor Name'] || '').trim()
          const scanRef = String(raw['Scan Ref'] || '').trim()
          const scanKey = scanRef.toLowerCase()

          if (!cust) {
            return {
              rowNumber,
              raw,
              status: 'invalid',
              reason: `Customer Code "${custCode || '(blank)'}" not found in Customers master`,
              summaryLabel: custCode || `Row ${rowNumber}`,
            }
          }
          if (cust.status !== 'Active') {
            return {
              rowNumber,
              raw,
              status: 'invalid',
              reason: `Customer "${custCode}" is ${cust.status} (must be Active)`,
              summaryLabel: `${custCode} • ${cust.name}`,
            }
          }
          if (!sgp) {
            return {
              rowNumber,
              raw,
              status: 'invalid',
              reason: `Product Code "${sgpCode || '(blank)'}" not found in Surgical Guide Products master`,
              summaryLabel: `${custCode} • ${sgpCode || '(blank)'}`,
            }
          }
          if (!IS_ISO_DATE.test(date)) {
            return {
              rowNumber,
              raw,
              status: 'invalid',
              reason: `Invalid Date "${date || '(blank)'}" (expected YYYY-MM-DD)`,
              summaryLabel: `${custCode} • ${sgpCode}`,
            }
          }
          if (!Number.isFinite(amount) || !(amount > 0)) {
            return {
              rowNumber,
              raw,
              status: 'invalid',
              reason: `Invalid Amount "${rawAmt ?? ''}" (must be a number > 0)`,
              summaryLabel: `${custCode} • ${sgpCode}`,
            }
          }
          if (!Number.isFinite(courierCharges) || courierCharges < 0) {
            return {
              rowNumber,
              raw,
              status: 'invalid',
              reason: `Invalid Courier Charges "${rawCourier ?? ''}" (must be a number >= 0)`,
              summaryLabel: `${custCode} • ${sgpCode}`,
            }
          }

          if (scanKey) {
            if (existingScanRefs.has(scanKey)) {
              return {
                rowNumber,
                raw,
                status: 'duplicate',
                reason: `Duplicate Scan Ref "${scanRef}" already exists in Surgical Guides`,
                summaryLabel: `${custCode} • ${scanRef}`,
              }
            }
            if (seenScanRefs.has(scanKey)) {
              return {
                rowNumber,
                raw,
                status: 'duplicate',
                reason: `Duplicate Scan Ref "${scanRef}" repeated in uploaded sheet`,
                summaryLabel: `${custCode} • ${scanRef}`,
              }
            }
            seenScanRefs.add(scanKey)
          }

          const compositeKey = [
            date,
            cust.id,
            sgp.id,
            (patientName || 'Clinical Case').toLowerCase(),
            amount.toFixed(2),
          ].join('|')
          if (existingCompositeKeys.has(compositeKey)) {
            return {
              rowNumber,
              raw,
              status: 'duplicate',
              reason: `Duplicate entry already exists (${date} / ${custCode} / ${sgp.code} / ${patientName || 'Clinical Case'} / ₹${amount})`,
              summaryLabel: `${custCode} • ${sgp.code}`,
            }
          }
          if (seenCompositeKeys.has(compositeKey)) {
            return {
              rowNumber,
              raw,
              status: 'duplicate',
              reason: `Duplicate entry repeated in uploaded sheet (${date} / ${custCode} / ${sgp.code} / ${patientName || 'Clinical Case'} / ₹${amount})`,
              summaryLabel: `${custCode} • ${sgp.code}`,
            }
          }
          seenCompositeKeys.add(compositeKey)

          return {
            rowNumber,
            raw,
            status: 'valid',
            summaryLabel: `${cust.name} • ${sgp.code} (₹${amount + courierCharges})`,
            parsed: {
              orderDate: date,
              expectedDate: addDaysISO(date, 4),
              customerId: cust.id,
              surgicalGuideProductId: sgp.id,
              productDescription: sgp.name,
              hsnCode: String(raw['HSN Code'] || sgp.hsnCode),
              patientName: patientName || 'Clinical Case',
              doctorName: doctorName || cust.contactPerson || 'Doctor',
              caseType: 'Single Implant Guide',
              archType: 'Maxilla (Upper)',
              implantSystem: 'FDS Tapered Hex',
              teethCount: 1,
              scanReference: scanRef || `CBCT-IMP-${date}-${rowNumber}`,
              amount,
              courierCharges,
              gstRate: sgp.gstRate,
            },
          }
        })
      }}
      onConfirmImport={(items, onFailed) => importSurgicalGuides(items, onFailed)}
    />
  )
}
