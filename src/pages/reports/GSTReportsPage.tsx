import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { computeAccountingReports, round2 } from '@/lib/erp-engine'
import { formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function GSTReportsPage() {
  const { state, notify } = useERP()
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')

  const { gst } = useMemo(() => computeAccountingReports(state, fromDate, toDate), [state, fromDate, toDate])

  const hsnSummary = useMemo(() => {
    const map = new Map<
      string,
      { hsn: string; qty: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }
    >()
    state.salesInvoices
      .filter((i) => i.status !== 'Cancelled' && i.invoiceDate >= fromDate && i.invoiceDate <= toDate)
      .forEach((inv) => {
        inv.items.forEach((it) => {
          const prev = map.get(it.hsnCode) || {
            hsn: it.hsnCode,
            qty: 0,
            taxable: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            total: 0,
          }
          prev.qty += it.qty
          prev.taxable = round2(prev.taxable + it.taxableAmount)
          prev.cgst = round2(prev.cgst + it.cgstAmount)
          prev.sgst = round2(prev.sgst + it.sgstAmount)
          prev.igst = round2(prev.igst + it.igstAmount)
          prev.total = round2(prev.total + it.totalAmount)
          map.set(it.hsnCode, prev)
        })
      })
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [state.salesInvoices, fromDate, toDate])

  return (
    <div className="space-y-4">
      <PageHeader
        title="GST Reports & HSN Summary"
        subtitle="GSTR-1 Sales GST, GSTR-2 Purchase ITC, CGST/SGST/IGST breakdown & HSN-wise summary (Demo)"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(hsnSummary, 'fredna-gst-hsn-summary', 'HSNSummary')
                notify('Exported', 'GST HSN Summary exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export HSN Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print GST Report
            </Button>
          </>
        }
      />

      <div className="flex items-center gap-2 rounded-lg border bg-white p-3 text-xs no-print">
        <span className="font-medium">Return Period:</span>
        <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-36" />
        <span>to</span>
        <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-36" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Sales Output GST (GSTR-1)</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Taxable Sales:</span><strong>{formatINR(gst.salesTaxable)}</strong></div>
            <div className="flex justify-between"><span>CGST:</span><span>{formatINR(gst.salesCGST)}</span></div>
            <div className="flex justify-between"><span>SGST:</span><span>{formatINR(gst.salesSGST)}</span></div>
            <div className="flex justify-between"><span>IGST:</span><span>{formatINR(gst.salesIGST)}</span></div>
            <div className="flex justify-between border-t pt-1 font-bold text-navy-900">
              <span>Total Output GST:</span><span>{formatINR(gst.salesGSTTotal)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Purchase Input ITC (GSTR-2)</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Taxable Purchases:</span><strong>{formatINR(gst.purchaseTaxable)}</strong></div>
            <div className="flex justify-between"><span>Input CGST:</span><span>{formatINR(gst.purchaseCGST)}</span></div>
            <div className="flex justify-between"><span>Input SGST:</span><span>{formatINR(gst.purchaseSGST)}</span></div>
            <div className="flex justify-between"><span>Input IGST:</span><span>{formatINR(gst.purchaseIGST)}</span></div>
            <div className="flex justify-between border-t pt-1 font-bold text-emerald-700">
              <span>Total Input ITC:</span><span>{formatINR(gst.purchaseGSTTotal)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Net GST Liability</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between"><span>Output GST:</span><span>{formatINR(gst.salesGSTTotal)}</span></div>
            <div className="flex justify-between"><span>Less Input ITC:</span><span className="text-emerald-700">- {formatINR(gst.purchaseGSTTotal)}</span></div>
            <div className="flex justify-between border-t pt-2 text-base font-bold text-red-600">
              <span>Net Payable:</span><span>{formatINR(gst.netGSTPayable)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="print-container">
        <CardHeader><CardTitle>HSN-Wise Sales Summary</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-slate-50 text-slate-600">
                <th className="p-2.5 text-left">HSN Code</th>
                <th className="p-2.5 text-right">Total Qty</th>
                <th className="p-2.5 text-right">Taxable Value</th>
                <th className="p-2.5 text-right">CGST</th>
                <th className="p-2.5 text-right">SGST</th>
                <th className="p-2.5 text-right">IGST</th>
                <th className="p-2.5 text-right">Invoice Value</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {hsnSummary.map((h) => (
                <tr key={h.hsn}>
                  <td className="p-2.5 font-mono font-semibold text-navy-900">{h.hsn}</td>
                  <td className="p-2.5 text-right">{h.qty}</td>
                  <td className="p-2.5 text-right">{formatINR(h.taxable)}</td>
                  <td className="p-2.5 text-right">{formatINR(h.cgst)}</td>
                  <td className="p-2.5 text-right">{formatINR(h.sgst)}</td>
                  <td className="p-2.5 text-right">{formatINR(h.igst)}</td>
                  <td className="p-2.5 text-right font-semibold">{formatINR(h.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
