import { useMemo } from 'react'
import { Building, Landmark, Wallet } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { formatDate, formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function CashBankPage() {
  const { state } = useERP()

  const summary = useMemo(() => {
    const bankIn = state.receipts.filter((r) => r.paymentMode !== 'Cash').reduce((s, r) => s + r.amountReceived, 0)
    const cashIn = state.receipts.filter((r) => r.paymentMode === 'Cash').reduce((s, r) => s + r.amountReceived, 0)
    const bankOut =
      state.supplierPayments.filter((p) => p.paymentMode !== 'Cash').reduce((s, p) => s + p.amountPaid, 0) +
      state.expenses.filter((e) => e.paymentMode !== 'Cash').reduce((s, e) => s + e.amount, 0)
    const cashOut =
      state.supplierPayments.filter((p) => p.paymentMode === 'Cash').reduce((s, p) => s + p.amountPaid, 0) +
      state.expenses.filter((e) => e.paymentMode === 'Cash').reduce((s, e) => s + e.amount, 0)

    const hdfcBalance = 1150000 + bankIn - bankOut
    const pettyCashBalance = 100000 + cashIn - cashOut
    return { hdfcBalance, pettyCashBalance, total: hdfcBalance + pettyCashBalance }
  }, [state.receipts, state.supplierPayments, state.expenses])

  const recentEntries = useMemo(() => {
    const list: Array<{ id: string; date: string; ref: string; mode: string; party: string; inflow: number; outflow: number }> = []
    const custMap = new Map(state.customers.map((c) => [c.id, c.name]))
    const supMap = new Map(state.suppliers.map((s) => [s.id, s.name]))

    state.receipts.slice(0, 15).forEach((r) =>
      list.push({
        id: r.id,
        date: r.date,
        ref: r.receiptNumber,
        mode: r.paymentMode,
        party: `Receipt: ${custMap.get(r.customerId) || ''}`,
        inflow: r.amountReceived,
        outflow: 0,
      })
    )
    state.supplierPayments.slice(0, 10).forEach((p) =>
      list.push({
        id: p.id,
        date: p.date,
        ref: p.voucherNumber,
        mode: p.paymentMode,
        party: `Paid: ${supMap.get(p.supplierId) || ''}`,
        inflow: 0,
        outflow: p.amountPaid,
      })
    )
    state.expenses.forEach((e) =>
      list.push({
        id: e.id,
        date: e.date,
        ref: e.voucherNumber,
        mode: e.paymentMode,
        party: `Expense: ${e.ledgerName}`,
        inflow: 0,
        outflow: e.amount,
      })
    )
    return list.sort((a, b) => b.date.localeCompare(a.date))
  }, [state])

  return (
    <div className="space-y-5">
      <PageHeader title="Cash & Bank Book" subtitle="Live demo liquidity across HDFC Bank, UPI collections & Petty Cash" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">HDFC Bank Current A/C (Demo)</div>
              <div className="mt-1 text-xl font-bold text-navy-900">{formatINR(summary.hdfcBalance)}</div>
            </div>
            <Landmark className="h-8 w-8 text-blue-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Petty Cash in Hand</div>
              <div className="mt-1 text-xl font-bold text-emerald-700">{formatINR(summary.pettyCashBalance)}</div>
            </div>
            <Wallet className="h-8 w-8 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <div className="text-xs text-slate-500">Total Cash & Bank Balance</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{formatINR(summary.total)}</div>
            </div>
            <Building className="h-8 w-8 text-navy-700" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Cash & Bank Transactions</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2 text-left">Date</th>
                <th className="py-2 text-left">Voucher #</th>
                <th className="py-2 text-left">Mode</th>
                <th className="py-2 text-left">Particulars</th>
                <th className="py-2 text-right">Inflow (Dr)</th>
                <th className="py-2 text-right">Outflow (Cr)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {recentEntries.map((e) => (
                <tr key={e.id}>
                  <td className="py-2">{formatDate(e.date)}</td>
                  <td className="py-2 font-mono font-semibold">{e.ref}</td>
                  <td className="py-2">{e.mode}</td>
                  <td className="py-2">{e.party}</td>
                  <td className="py-2 text-right font-medium text-emerald-700">{e.inflow > 0 ? formatINR(e.inflow) : '-'}</td>
                  <td className="py-2 text-right font-medium text-red-600">{e.outflow > 0 ? formatINR(e.outflow) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
