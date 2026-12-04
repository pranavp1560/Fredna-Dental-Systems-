import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { round2 } from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportToExcel } from '@/lib/export-utils'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'

interface LedgerRow {
  id: string
  date: string
  voucherNo: string
  particulars: string
  type: 'Sales Invoice' | 'Receipt' | 'Credit Note'
  debit: number
  credit: number
  runningBalance: number
}

export function CustomerLedgerPage() {
  const { state, notify } = useERP()
  const [searchParams] = useSearchParams()
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '')
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState('2027-03-31')

  useEffect(() => {
    const q = searchParams.get('customer')
    if (q) setCustomerId(q)
  }, [searchParams])

  const customer = state.customers.find((c) => c.id === customerId)

  const ledgerData = useMemo(() => {
    if (!customer) return { opening: 0, rows: [] as LedgerRow[], totalDr: 0, totalCr: 0, closing: 0 }

    const raw: Array<Omit<LedgerRow, 'runningBalance'>> = []

    state.salesInvoices
      .filter((i) => i.customerId === customer.id && i.status !== 'Cancelled')
      .forEach((i) => {
        raw.push({
          id: i.id,
          date: i.invoiceDate,
          voucherNo: i.invoiceNumber,
          particulars: `GST Sales Invoice (${i.items.length} items)`,
          type: 'Sales Invoice',
          debit: i.grandTotal,
          credit: 0,
        })
      })

    state.receipts
      .filter((r) => r.customerId === customer.id)
      .forEach((r) => {
        raw.push({
          id: r.id,
          date: r.date,
          voucherNo: r.receiptNumber,
          particulars: `Receipt via ${r.paymentMode} (${r.transactionRef})`,
          type: 'Receipt',
          debit: 0,
          credit: r.amountReceived,
        })
      })

    state.creditNotes
      .filter((c) => c.customerId === customer.id)
      .forEach((c) => {
        raw.push({
          id: c.id,
          date: c.date,
          voucherNo: c.creditNoteNumber,
          particulars: `Credit Note (${c.reason})`,
          type: 'Credit Note',
          debit: 0,
          credit: c.totalAmount,
        })
      })

    raw.sort((a, b) => a.date.localeCompare(b.date))

    let opening = customer.openingBalance
    const periodRows: LedgerRow[] = []

    raw.forEach((r) => {
      if (r.date < fromDate) {
        opening = round2(opening + r.debit - r.credit)
      } else if (r.date <= toDate) {
        periodRows.push({ ...r, runningBalance: 0 })
      }
    })

    let bal = opening
    let totalDr = 0
    let totalCr = 0
    const rows = periodRows.map((r) => {
      bal = round2(bal + r.debit - r.credit)
      totalDr = round2(totalDr + r.debit)
      totalCr = round2(totalCr + r.credit)
      return { ...r, runningBalance: bal }
    })

    return { opening, rows, totalDr, totalCr, closing: bal }
  }, [customer, state.salesInvoices, state.receipts, state.creditNotes, fromDate, toDate])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customer Account Ledger"
        subtitle="Tally-style customer statement showing Opening Balance, Invoices, Credit Notes, Receipts & Closing Balance"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToExcel(
                  ledgerData.rows.map((r) => ({
                    Date: r.date,
                    'Voucher #': r.voucherNo,
                    Type: r.type,
                    Particulars: r.particulars,
                    'Debit (Dr)': r.debit,
                    'Credit (Cr)': r.credit,
                    'Running Balance': r.runningBalance,
                  })),
                  `ledger-${customer?.code || 'customer'}`,
                  'CustomerLedger'
                )
                notify('Exported', 'Customer Ledger exported to Excel.')
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export Excel
            </Button>
            <Button variant="default" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print Ledger
            </Button>
          </>
        }
      />

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-4 no-print">
        <div className="sm:col-span-2">
          <label className="text-[11px] font-medium text-slate-600">Select Customer</label>
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            {state.customers.map((c) => (
              <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <label className="text-[11px] font-medium text-slate-600">From Date</label>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div>
          <label className="text-[11px] font-medium text-slate-600">To Date</label>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      {/* Ledger Statement */}
      <Card className="print-container">
        <CardHeader className="border-b bg-slate-50/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">{customer?.name}</CardTitle>
              <p className="text-xs text-slate-500">
                Code: {customer?.code} • GSTIN: {customer?.gstin || 'Unregistered'} • Period: {formatDate(fromDate)} to{' '}
                {formatDate(toDate)}
              </p>
            </div>
            <div className="text-right text-xs">
              <div className="text-slate-500">Closing Balance</div>
              <div className={`text-lg font-bold ${ledgerData.closing > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                {formatINR(Math.abs(ledgerData.closing))} {ledgerData.closing >= 0 ? 'Dr' : 'Cr'}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-slate-50 text-slate-600">
                <th className="p-2.5 text-left">Date</th>
                <th className="p-2.5 text-left">Voucher #</th>
                <th className="p-2.5 text-left">Type</th>
                <th className="p-2.5 text-left">Particulars</th>
                <th className="p-2.5 text-right">Debit (₹)</th>
                <th className="p-2.5 text-right">Credit (₹)</th>
                <th className="p-2.5 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-blue-50/30 font-medium">
                <td className="p-2.5">{formatDate(fromDate)}</td>
                <td className="p-2.5">-</td>
                <td className="p-2.5">Opening</td>
                <td className="p-2.5">Opening Balance Brought Forward</td>
                <td className="p-2.5 text-right tabular-nums">{ledgerData.opening > 0 ? formatINR(ledgerData.opening) : '-'}</td>
                <td className="p-2.5 text-right tabular-nums">{ledgerData.opening < 0 ? formatINR(Math.abs(ledgerData.opening)) : '-'}</td>
                <td className="p-2.5 text-right font-semibold tabular-nums">
                  {formatINR(Math.abs(ledgerData.opening))} {ledgerData.opening >= 0 ? 'Dr' : 'Cr'}
                </td>
              </tr>
              {ledgerData.rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="p-2.5">{formatDate(r.date)}</td>
                  <td className="p-2.5 font-mono font-medium text-navy-900">{r.voucherNo}</td>
                  <td className="p-2.5">{r.type}</td>
                  <td className="p-2.5">{r.particulars}</td>
                  <td className="p-2.5 text-right tabular-nums">{r.debit > 0 ? formatINR(r.debit) : '-'}</td>
                  <td className="p-2.5 text-right tabular-nums text-emerald-700">{r.credit > 0 ? formatINR(r.credit) : '-'}</td>
                  <td className="p-2.5 text-right font-semibold tabular-nums">
                    {formatINR(Math.abs(r.runningBalance))} {r.runningBalance >= 0 ? 'Dr' : 'Cr'}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-navy-900 bg-slate-50 font-bold">
                <td colSpan={4} className="p-2.5 text-right">Totals & Closing Balance:</td>
                <td className="p-2.5 text-right tabular-nums">{formatINR(ledgerData.totalDr)}</td>
                <td className="p-2.5 text-right tabular-nums text-emerald-700">{formatINR(ledgerData.totalCr)}</td>
                <td className="p-2.5 text-right tabular-nums text-navy-900">
                  {formatINR(Math.abs(ledgerData.closing))} {ledgerData.closing >= 0 ? 'Dr' : 'Cr'}
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
