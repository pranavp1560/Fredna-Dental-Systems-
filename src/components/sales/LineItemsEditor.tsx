import { Plus, Trash2 } from 'lucide-react'
import type { LineItemBase, Product } from '@/types/erp'
import { calculateDocumentTotals, calculateLineItem } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'

interface LineItemsEditorProps {
  products: Product[]
  items: LineItemBase[]
  onChange: (items: LineItemBase[]) => void
  companyStateCode: string
  partyStateCode: string
  usePurchasePrice?: boolean
  includeGst?: boolean
}

export function LineItemsEditor({
  products,
  items,
  onChange,
  companyStateCode,
  partyStateCode,
  usePurchasePrice = false,
  includeGst = true,
}: LineItemsEditorProps) {
  const productMap = new Map(products.map((p) => [p.id, p]))

  const addRow = () => {
    const prod = products[0]
    if (!prod) return
    const newItem = calculateLineItem(
      {
        id: `LI-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        product: prod,
        qty: 1,
        rate: usePurchasePrice ? prod.purchasePrice : prod.sellingPrice,
        discountPercent: 0,
        includeGst,
      },
      companyStateCode,
      partyStateCode
    )
    onChange([...items, newItem])
  }

  const updateRow = (
    idx: number,
    patch: { productId?: string; qty?: number; rate?: number; discountPercent?: number }
  ) => {
    const current = items[idx]
    const prod = productMap.get(patch.productId ?? current.productId)
    if (!prod) return
    const nextRate =
      patch.productId !== undefined
        ? usePurchasePrice
          ? prod.purchasePrice
          : prod.sellingPrice
        : patch.rate ?? current.rate

    const updated = calculateLineItem(
      {
        id: current.id,
        product: prod,
        qty: patch.qty ?? current.qty,
        rate: nextRate,
        discountPercent: patch.discountPercent ?? current.discountPercent,
        includeGst,
      },
      companyStateCode,
      partyStateCode
    )
    const copy = [...items]
    copy[idx] = updated
    onChange(copy)
  }

  const removeRow = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx))
  }

  const totals = calculateDocumentTotals(items)
  const isInterState = companyStateCode !== partyStateCode

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800">
          Line Items ({includeGst ? (isInterState ? 'Inter-State IGST' : 'Intra-State CGST + SGST') : 'GST Excluded'})
        </span>
        <Button type="button" size="sm" variant="outline" onClick={addRow}>
          <Plus className="h-3.5 w-3.5" /> Add Product Line
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b bg-slate-50 text-slate-600">
              <th className="p-2 text-left min-w-[210px]">Product</th>
              <th className="p-2 text-right">Stock</th>
              <th className="p-2 text-right w-20">Qty</th>
              <th className="p-2 text-right w-24">Rate (₹)</th>
              <th className="p-2 text-right w-20">Disc %</th>
              <th className="p-2 text-right">Taxable</th>
              <th className="p-2 text-right">GST</th>
              <th className="p-2 text-right">Total</th>
              <th className="p-2 w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((it, idx) => {
              const p = productMap.get(it.productId)
              const avail = p ? Math.max(0, p.currentStock - p.reservedStock) : 0
              const gstAmt = it.cgstAmount + it.sgstAmount + it.igstAmount
              return (
                <tr key={it.id}>
                  <td className="p-1.5">
                    <Select
                      value={it.productId}
                      onChange={(e) => updateRow(idx, { productId: e.target.value })}
                      className="h-9 max-w-[260px] truncate text-xs"
                    >
                      {products.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.sku} — {prod.name}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="p-1.5 text-right tabular-nums text-slate-500">
                    {avail} {it.uom}
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) => updateRow(idx, { qty: Math.max(1, Number(e.target.value)) })}
                      className="h-8 text-right"
                    />
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="number"
                      min={0}
                      value={it.rate}
                      onChange={(e) => updateRow(idx, { rate: Math.max(0, Number(e.target.value)) })}
                      className="h-8 text-right"
                    />
                  </td>
                  <td className="p-1.5">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={it.discountPercent}
                      onChange={(e) => updateRow(idx, { discountPercent: Number(e.target.value) })}
                      className="h-8 text-right"
                    />
                  </td>
                  <td className="p-1.5 text-right tabular-nums">{formatINR(it.taxableAmount)}</td>
                  <td className="p-1.5 text-right tabular-nums text-slate-600">
                    {formatINR(gstAmt)} ({it.gstRate}%)
                  </td>
                  <td className="p-1.5 text-right font-semibold tabular-nums">{formatINR(it.totalAmount)}</td>
                  <td className="p-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              )
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={9} className="p-4 text-center text-slate-400">
                  Click "Add Product Line" to add dental items.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap justify-end gap-6 rounded-lg bg-slate-50 p-3 text-xs">
        <div>
          <span className="text-slate-500">Taxable: </span>
          <strong className="tabular-nums">{formatINR(totals.taxableAmount)}</strong>
        </div>
        {isInterState ? (
          <div>
            <span className="text-slate-500">IGST: </span>
            <strong className="tabular-nums">{formatINR(totals.igstTotal)}</strong>
          </div>
        ) : (
          <>
            <div>
              <span className="text-slate-500">CGST: </span>
              <strong className="tabular-nums">{formatINR(totals.cgstTotal)}</strong>
            </div>
            <div>
              <span className="text-slate-500">SGST: </span>
              <strong className="tabular-nums">{formatINR(totals.sgstTotal)}</strong>
            </div>
          </>
        )}
        <div>
          <span className="text-slate-500">Round Off: </span>
          <strong className="tabular-nums">{formatINR(totals.roundOff)}</strong>
        </div>
        <div className="text-sm text-navy-900">
          <span>Grand Total: </span>
          <strong className="tabular-nums">{formatINR(totals.grandTotal)}</strong>
        </div>
      </div>
    </div>
  )
}
