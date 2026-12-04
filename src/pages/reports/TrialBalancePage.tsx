import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { computeAccountingReports, round2 } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function TrialBalancePage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')

  const reports = useMemo(() => computeAccountingReports(state, fromDate, toDate), [state, fromDate, toDate])

  const totals = useMemo(() => {
    return reports.trialBalance.reduce(
      (acc, r) => ({
        openDr: round2(acc.openDr + r.openingDr),
        openCr: round2(acc.openCr + r.openingCr),
        perDr: round2(acc.perDr + r.periodDr),
        perCr: round2(acc.perCr + r.periodCr),
        closeDr: round2(acc.closeDr + r.closingDr),
        closeCr: round2(acc.closeCr + r.closingCr),
      }),
      { openDr: 0, openCr: 0, perDr: 0, perCr: 0, closeDr: 0, closeCr: 0 }
    )
  }, [reports.trialBalance])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Trial Balance (Tally-Style)"
        subtitle="Coherent demo ledger summary derived from sales, purchases, receipts, payments & inventory"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(
                  reports.trialBalance.map((r) => ({
                    'Ledger Name': r.ledger,
                    Group: r.group,
                    'Opening Debit': r.openingDr,
                    'Opening Credit': r.openingCr,
                    'Period Debit': r.periodDr,
                    'Period Credit': r.periodCr,
                    'Closing Debit': r.closingDr,
                    'Closing Credit': r.closingCr,
                  })),
                  'fredna-trial-balance-demo',
                  'TrialBalance'
                )
                notify('Exported', 'Trial Balance exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print Report
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 no-print">
        <span>
          <strong>Demo Presentation Notice:</strong> Figures below dynamically reflect your local ERP demo transactions and are for presentation only, not statutory audited books.
        </span>
        <div className="flex items-center gap-2">
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-36 bg-white" />
          <span>to</span>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-36 bg-white" />
        </div>
      </div>

      <Card className="print-container">
        <CardHeader className="border-b bg-slate-50/70">
          <CardTitle>{state.companySettings.companyName} — Trial Balance</CardTitle>
          <CardDescription>Period: {fromDate} to {toDate}</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-navy-900 text-white">
                <th className="p-2.5 text-left">Ledger Account</th>
                <th className="p-2.5 text-left">Group</th>
                <th className="p-2.5 text-right">Opening Dr</th>
                <th className="p-2.5 text-right">Opening Cr</th>
                <th className="p-2.5 text-right">Period Dr</th>
                <th className="p-2.5 text-right">Period Cr</th>
                <th className="p-2.5 text-right">Closing Dr</th>
                <th className="p-2.5 text-right">Closing Cr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.trialBalance.map((r) => (
                <tr key={r.ledger} className="hover:bg-slate-50">
                  <td className="p-2.5 font-medium text-slate-900">{r.ledger}</td>
                  <td className="p-2.5 text-slate-500">{r.group}</td>
                  <td className="p-2.5 text-right tabular-nums">{r.openingDr ? formatINR(r.openingDr) : '-'}</td>
                  <td className="p-2.5 text-right tabular-nums">{r.openingCr ? formatINR(r.openingCr) : '-'}</td>
                  <td className="p-2.5 text-right tabular-nums">{r.periodDr ? formatINR(r.periodDr) : '-'}</td>
                  <td className="p-2.5 text-right tabular-nums">{r.periodCr ? formatINR(r.periodCr) : '-'}</td>
                  <td className="p-2.5 text-right font-semibold tabular-nums">{r.closingDr ? formatINR(r.closingDr) : '-'}</td>
                  <td className="p-2.5 text-right font-semibold tabular-nums">{r.closingCr ? formatINR(r.closingCr) : '-'}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-navy-900 bg-slate-100 font-bold text-navy-900">
                <td colSpan={2} className="p-2.5">Grand Total</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(totals.openDr)}</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(totals.openCr)}</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(totals.perDr)}</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(totals.perCr)}</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(totals.closeDr)}</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(totals.closeCr)}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
