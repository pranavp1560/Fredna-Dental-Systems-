import { useMemo } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { computeAccountingReports } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function BalanceSheetPage() {
  const { state, notify } = useERP()
  const { balanceSheet: bs } = useMemo(() => computeAccountingReports(state), [state])

  const liabilitiesTotal =
    bs.liabilitiesAndCapital.capital +
    bs.liabilitiesAndCapital.retainedEarningsAndProfit +
    bs.liabilitiesAndCapital.payables +
    bs.liabilitiesAndCapital.gstPayable +
    bs.liabilitiesAndCapital.balancingReserve

  return (
    <div className="space-y-4">
      <PageHeader
        title="Balance Sheet (Demo Statement)"
        subtitle="Live Assets, Liabilities, Capital, Receivables, Payables & Closing Dental Inventory"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(
                  [
                    { Section: 'Assets', Account: 'Fixed Assets', Amount: bs.assets.fixedAssets },
                    { Section: 'Assets', Account: 'Closing Dental Inventory', Amount: bs.assets.inventory },
                    { Section: 'Assets', Account: 'Trade Receivables', Amount: bs.assets.receivables },
                    { Section: 'Assets', Account: 'Cash & Bank Balances', Amount: bs.assets.cashAndBank },
                    { Section: 'Assets', Account: 'Input GST Credit (ITC)', Amount: bs.assets.inputGstCredit },
                    { Section: 'Liabilities', Account: 'Capital Account', Amount: bs.liabilitiesAndCapital.capital },
                    { Section: 'Liabilities', Account: 'Current Period Net Profit', Amount: bs.liabilitiesAndCapital.retainedEarningsAndProfit },
                    { Section: 'Liabilities', Account: 'Trade Payables', Amount: bs.liabilitiesAndCapital.payables },
                    { Section: 'Liabilities', Account: 'Output GST Payable', Amount: bs.liabilitiesAndCapital.gstPayable },
                  ],
                  'fredna-balance-sheet',
                  'BalanceSheet'
                )
                notify('Exported', 'Balance Sheet exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print Balance Sheet
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 print-container">
        <Card>
          <CardHeader className="border-b bg-navy-900 text-white rounded-t-lg">
            <CardTitle className="text-white">Liabilities & Capital</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs">
              <tbody className="divide-y">
                <tr>
                  <td className="p-3 font-medium">Promoters Capital Account</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.liabilitiesAndCapital.capital)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Current Period Net Profit / Surplus</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.liabilitiesAndCapital.retainedEarningsAndProfit)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Opening Reserves & Surplus (Balancing)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.liabilitiesAndCapital.balancingReserve)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Sundry Creditors (Trade Payables)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.liabilitiesAndCapital.payables)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Duties & Taxes (Output GST Payable)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.liabilitiesAndCapital.gstPayable)}</td>
                </tr>
                <tr className="border-t-2 border-navy-900 bg-slate-100 font-bold text-sm">
                  <td className="p-3">Total Liabilities & Capital</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(liabilitiesTotal)}</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b bg-navy-900 text-white rounded-t-lg">
            <CardTitle className="text-white">Assets</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs">
              <tbody className="divide-y">
                <tr>
                  <td className="p-3 font-medium">Fixed Assets (Lab & Warehouse Equipment)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.assets.fixedAssets)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Closing Stock-in-Hand ({state.products.length} FDS SKUs)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.assets.inventory)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Sundry Debtors (Trade Receivables)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.assets.receivables)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Cash & Bank Balances</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.assets.cashAndBank)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-medium">Input GST Credit Receivable (ITC)</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.assets.inputGstCredit)}</td>
                </tr>
                <tr className="border-t-2 border-navy-900 bg-slate-100 font-bold text-sm">
                  <td className="p-3">Total Assets</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(bs.assets.totalAssets)}</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
