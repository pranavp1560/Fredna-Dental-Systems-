import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { computeAccountingReports } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function ProfitLossPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')

  const { profitAndLoss: pl } = useMemo(
    () => computeAccountingReports(state, fromDate, toDate),
    [state, fromDate, toDate]
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Profit & Loss Statement"
        subtitle="Trading & P&L Account connected live to Sales Invoices, Sales Returns, COGS & Expenses (Demo)"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(
                  [
                    { Particular: 'Sales Revenue (Taxable)', Amount: pl.salesRevenue },
                    { Particular: 'Less: Sales Returns', Amount: -pl.salesReturns },
                    { Particular: 'Net Sales', Amount: pl.netSales },
                    { Particular: 'Less: Cost of Goods Sold (COGS)', Amount: -pl.cogs },
                    { Particular: 'Gross Profit', Amount: pl.grossProfit },
                    { Particular: 'Less: Operating Expenses', Amount: -pl.operatingExpenses },
                    { Particular: 'Net Profit', Amount: pl.netProfit },
                  ],
                  'fredna-profit-and-loss',
                  'ProfitAndLoss'
                )
                notify('Exported', 'Profit & Loss Statement downloaded.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print P&L
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-white p-3 text-xs no-print">
        <span className="font-medium text-slate-700">Period:</span>
        <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-36" />
        <span>to</span>
        <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-36" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 no-print">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Net Sales</div>
            <div className="mt-1 text-xl font-bold text-navy-900">{formatINR(pl.netSales)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Cost of Goods Sold</div>
            <div className="mt-1 text-xl font-bold text-slate-800">{formatINR(pl.cogs)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Gross Profit ({pl.grossMarginPct}%)</div>
            <div className="mt-1 text-xl font-bold text-blue-700">{formatINR(pl.grossProfit)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Net Profit ({pl.netMarginPct}%)</div>
            <div className={`mt-1 text-xl font-bold ${pl.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatINR(pl.netProfit)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="print-container">
        <CardHeader className="border-b bg-slate-50/70">
          <CardTitle>{state.companySettings.companyName} — Statement of Profit & Loss</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-slate-50 font-semibold text-slate-700">
                <td className="p-3">Income & Revenue</td>
                <td className="p-3 text-right">Amount (₹)</td>
              </tr>
              <tr>
                <td className="p-3 pl-6">Gross Sales Revenue (Excl. GST)</td>
                <td className="p-3 text-right tabular-nums">{formatINR(pl.salesRevenue)}</td>
              </tr>
              <tr>
                <td className="p-3 pl-6 text-red-600">Less: Sales Returns & Credit Notes</td>
                <td className="p-3 text-right tabular-nums text-red-600">- {formatINR(pl.salesReturns)}</td>
              </tr>
              <tr className="bg-blue-50/40 font-semibold">
                <td className="p-3">Net Sales Revenue</td>
                <td className="p-3 text-right tabular-nums">{formatINR(pl.netSales)}</td>
              </tr>
              <tr>
                <td className="p-3 pl-6">Less: Cost of Goods Sold (COGS on Billed Dental Products)</td>
                <td className="p-3 text-right tabular-nums">- {formatINR(pl.cogs)}</td>
              </tr>
              <tr className="bg-slate-100 font-bold text-navy-900">
                <td className="p-3">Gross Profit ({pl.grossMarginPct}% Margin)</td>
                <td className="p-3 text-right tabular-nums">{formatINR(pl.grossProfit)}</td>
              </tr>
              <tr className="bg-slate-50 font-semibold text-slate-700">
                <td colSpan={2} className="p-3">Operating Expenses Breakdown</td>
              </tr>
              {state.expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="p-3 pl-6 text-xs text-slate-700">
                    {exp.ledgerName} <span className="text-slate-400">({exp.category})</span>
                  </td>
                  <td className="p-3 text-right text-xs tabular-nums">{formatINR(exp.amount)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="p-3 pl-6">Total Operating Expenses</td>
                <td className="p-3 text-right tabular-nums text-red-600">- {formatINR(pl.operatingExpenses)}</td>
              </tr>
              <tr className="border-t-2 border-navy-900 bg-emerald-50 text-base font-bold text-emerald-900">
                <td className="p-3.5">Net Profit / (Loss) for Period ({pl.netMarginPct}%)</td>
                <td className="p-3.5 text-right tabular-nums">{formatINR(pl.netProfit)}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
