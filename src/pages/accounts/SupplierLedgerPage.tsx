import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { round2 } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/input'

export function SupplierLedgerPage() {
  const { state, notify } = useERP()
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '')
  const supplier = state.suppliers.find((s) => s.id === supplierId)

  const ledger = useMemo(() => {
    if (!supplier) return { opening: 0, rows: [], closing: 0 }
    const entries: Array<{ id: string; date: string; vNo: string; particulars: string; dr: number; cr: number }> = []

    state.purchaseInvoices
      .filter((p) => p.supplierId === supplier.id)
      .forEach((p) => {
        entries.push({
          id: p.id,
          date: p.billDate,
          vNo: p.billNumber,
          particulars: `Purchase Bill (${p.supplierInvoiceNumber})`,
          dr: 0,
          cr: p.grandTotal,
        })
      })

    state.supplierPayments
      .filter((sp) => sp.supplierId === supplier.id)
      .forEach((sp) => {
        entries.push({
          id: sp.id,
          date: sp.date,
          vNo: sp.voucherNumber,
          particulars: `Payment via ${sp.paymentMode} (${sp.transactionRef})`,
          dr: sp.amountPaid,
          cr: 0,
        })
      })

    entries.sort((a, b) => a.date.localeCompare(b.date))
    let bal = supplier.openingBalance
    const rows = entries.map((e) => {
      bal = round2(bal + e.cr - e.dr)
      return { ...e, bal }
    })
    return { opening: supplier.openingBalance, rows, closing: bal }
  }, [supplier, state.purchaseInvoices, state.supplierPayments])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Supplier Account Ledger"
        subtitle="Track purchase bills, payments made, and closing payable balance"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(ledger.rows, `supplier-ledger-${supplier?.code}`, 'SupplierLedger')
                notify('Exported', 'Supplier Ledger exported.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </>
        }
      />

      <div className="rounded-lg border bg-white p-3 max-w-md no-print">
        <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          {state.suppliers.map((s) => (
            <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
          ))}
        </Select>
      </div>

      <Card className="print-container">
        <CardHeader className="border-b bg-slate-50/70">
          <div className="flex justify-between items-center">
            <CardTitle>{supplier?.name}</CardTitle>
            <div className="text-right text-xs">
              <div className="text-slate-500">Closing Payable</div>
              <div className="text-lg font-bold text-navy-900">{formatINR(ledger.closing)} Cr</div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-slate-50 text-slate-600">
                <th className="p-2.5 text-left">Date</th>
                <th className="p-2.5 text-left">Voucher #</th>
                <th className="p-2.5 text-left">Particulars</th>
                <th className="p-2.5 text-right">Debit (Paid)</th>
                <th className="p-2.5 text-right">Credit (Billed)</th>
                <th className="p-2.5 text-right">Running Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr className="bg-blue-50/30 font-medium">
                <td className="p-2.5">Opening</td>
                <td className="p-2.5">-</td>
                <td className="p-2.5">Opening Payable Balance</td>
                <td className="p-2.5 text-right">-</td>
                <td className="p-2.5 text-right">{formatINR(ledger.opening)}</td>
                <td className="p-2.5 text-right font-semibold">{formatINR(ledger.opening)} Cr</td>
              </tr>
              {ledger.rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-2.5">{formatDate(r.date)}</td>
                  <td className="p-2.5 font-mono">{r.vNo}</td>
                  <td className="p-2.5">{r.particulars}</td>
                  <td className="p-2.5 text-right text-emerald-700">{r.dr > 0 ? formatINR(r.dr) : '-'}</td>
                  <td className="p-2.5 text-right">{r.cr > 0 ? formatINR(r.cr) : '-'}</td>
                  <td className="p-2.5 text-right font-semibold">{formatINR(r.bal)} Cr</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
