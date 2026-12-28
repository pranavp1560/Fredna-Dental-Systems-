import React, { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Mail,
  MapPin,
  Phone,
  Plus,
  Printer,
  User,
} from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import {
  getCustomerLedger,
  getCustomerOutstanding,
  getInvoiceOutstanding,
  getInvoiceStatusComputed,
} from '@/lib/erp-engine'
import { formatDate, formatINR } from '@/lib/formatters'
import { exportCustomerLedgerExcel, exportCustomerLedgerPDF } from '@/lib/export-utils'
import type { SalesInvoice } from '@/types/erp'
import { PageHeader, StatusBadge } from '@/components/shared/PageHeader'
import { InvoicePrintView } from '@/components/sales/InvoicePrintView'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state, can, recordDownload, notify } = useERP()

  const customer = state.customers.find((c) => c.id === id)

  const [tab, setTab] = useState<'overview' | 'orders' | 'invoices' | 'ledger'>('overview')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [txType, setTxType] = useState('ALL')
  const [printInvoice, setPrintInvoice] = useState<SalesInvoice | null>(null)
  const [statementPrintOpen, setStatementPrintOpen] = useState(false)

  const orders = useMemo(
    () =>
      state.salesOrders
        .filter((o) => o.customerId === id)
        .sort((a, b) => b.orderDate.localeCompare(a.orderDate)),
    [state.salesOrders, id]
  )
  const invoices = useMemo(
    () =>
      state.salesInvoices
        .filter((i) => i.customerId === id)
        .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
    [state.salesInvoices, id]
  )
  const receipts = useMemo(
    () =>
      state.receipts
        .filter((r) => r.customerId === id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.receipts, id]
  )

  const stats = useMemo(
    () =>
      customer
        ? getCustomerOutstanding(customer, state.salesInvoices, state.creditNotes, state.receipts)
        : { openingBalance: 0, invoicedTotal: 0, paidTotal: 0, creditNoteTotal: 0, unallocatedReceipts: 0, outstanding: 0 },
    [customer, state.salesInvoices, state.creditNotes, state.receipts]
  )

  const fullLedger = useMemo(
    () =>
      customer
        ? getCustomerLedger(state, customer)
        : { openingBalance: 0, totalDebit: 0, totalCredit: 0, closingBalance: 0, rows: [] },
    [state, customer]
  )

  const filteredLedger = useMemo(
    () =>
      customer
        ? getCustomerLedger(state, customer, fromDate, toDate, txType)
        : { openingBalance: 0, totalDebit: 0, totalCredit: 0, closingBalance: 0, rows: [] },
    [state, customer, fromDate, toDate, txType]
  )

  if (!customer) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate('/customers')}>
          <ArrowLeft className="h-4 w-4" /> Back to Customers
        </Button>
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            Customer record not found.
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleExportExcel = () => {
    exportCustomerLedgerExcel({
      company: state.companySettings,
      customer,
      fromDate,
      toDate,
      openingBalance: filteredLedger.openingBalance,
      totalDebit: filteredLedger.totalDebit,
      totalCredit: filteredLedger.totalCredit,
      closingBalance: filteredLedger.closingBalance,
      rows: filteredLedger.rows,
    })
    recordDownload({
      fileName: `ledger-${customer.code}-${fromDate || 'all'}-to-${toDate || 'all'}.xlsx`,
      fileType: 'Excel Export',
      module: 'Customers',
      recordCount: filteredLedger.rows.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify({
        rows: filteredLedger.rows.map((r) => ({
          Date: r.date,
          Type: r.transactionType,
          Ref: r.referenceNumber,
          Description: r.description,
          Debit: r.debit,
          Credit: r.credit,
          RunningBalance: r.runningBalance,
        })),
        sheetName: 'CustomerLedger',
      }),
    })
    notify('Statement Exported (Excel)', `Ledger statement for ${customer.name} downloaded.`)
  }

  const handleExportPDF = () => {
    exportCustomerLedgerPDF({
      company: state.companySettings,
      customer,
      fromDate,
      toDate,
      openingBalance: filteredLedger.openingBalance,
      totalDebit: filteredLedger.totalDebit,
      totalCredit: filteredLedger.totalCredit,
      closingBalance: filteredLedger.closingBalance,
      rows: filteredLedger.rows,
    })
    notify('Statement Exported (PDF)', `PDF Ledger statement for ${customer.name} downloaded.`)
  }

  const recentTransactions = [...fullLedger.rows].reverse().slice(0, 8)

  return (
    <div className="space-y-5">
      <div className="no-print flex items-center gap-2 text-xs text-slate-500">
        <button
          type="button"
          onClick={() => navigate('/customers')}
          className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Customers
        </button>
        <span>/</span>
        <span>Masters</span>
        <span>/</span>
        <span className="font-semibold text-slate-800">{customer.code}</span>
      </div>

      <PageHeader
        title={customer.name}
        subtitle={`${customer.code} • ${customer.type} • GSTIN: ${customer.gstin || 'Unregistered'} • ${customer.city}, ${customer.state}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate('/customers')}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            {can('customers', 'edit') && (
              <Button variant="outline" size="sm" onClick={() => navigate(`/customers/${customer.id}/edit`)}>
                <Edit3 className="h-4 w-4" /> Edit Customer
              </Button>
            )}
            {can('orders', 'add') && (
              <Button size="sm" onClick={() => navigate(`/orders/new?customer=${customer.id}`)}>
                <Plus className="h-4 w-4" /> New Order
              </Button>
            )}
          </div>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="no-print">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="invoices">Invoices ({invoices.length})</TabsTrigger>
          <TabsTrigger value="ledger">Ledger / Statement ({fullLedger.rows.length})</TabsTrigger>
        </TabsList>

        {/* TAB 1: OVERVIEW */}
        <TabsContent value="overview" className="space-y-5">
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Total Orders</div>
                <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{orders.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Total Invoices</div>
                <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{invoices.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Total Sales</div>
                <div className="mt-1 text-2xl font-bold text-navy-900 tabular-nums">{formatINR(stats.invoicedTotal)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Payments Received</div>
                <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">{formatINR(stats.paidTotal)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Outstanding Balance</div>
                <div className="mt-1 text-2xl font-bold text-red-600 tabular-nums">{formatINR(stats.outstanding)}</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Customer Profile</CardTitle>
                  <StatusBadge status={customer.status} />
                </div>
                <CardDescription>Master contact, GST & address details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <div className="font-semibold text-slate-900">{customer.name}</div>
                    <div className="text-slate-500">
                      Code: <span className="font-mono font-medium">{customer.code}</span> • {customer.type}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <div className="font-medium text-slate-800">{customer.contactPerson}</div>
                    <div className="text-slate-500">GSTIN: {customer.gstin || 'Unregistered'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{customer.phone}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{customer.email}</span>
                </div>
                <div className="flex items-start gap-2.5 border-t border-slate-100 pt-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="space-y-1.5">
                    <div>
                      <div className="font-semibold text-slate-700">Billing Address</div>
                      <div className="text-slate-600">{customer.billingAddress}</div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-700">Shipping Address</div>
                      <div className="text-slate-600">{customer.shippingAddress || customer.billingAddress}</div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-[11px]">
                  <div>
                    <span className="text-slate-500">Credit Limit:</span>{' '}
                    <strong>{formatINR(customer.creditLimit)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Credit Days:</span> <strong>{customer.creditDays} Days</strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Financial Transactions</CardTitle>
                  <CardDescription>Latest invoices, payments received, and credit notes</CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => setTab('ledger')}>
                  Full Statement
                </Button>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 text-left font-medium">Date</th>
                      <th className="py-2 text-left font-medium">Type</th>
                      <th className="py-2 text-left font-medium">Reference</th>
                      <th className="py-2 text-right font-medium">Debit</th>
                      <th className="py-2 text-right font-medium">Credit</th>
                      <th className="py-2 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentTransactions.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-2 text-slate-600">{formatDate(r.date)}</td>
                        <td className="py-2">
                          <StatusBadge status={r.transactionType} />
                        </td>
                        <td className="py-2 font-mono font-semibold text-navy-900">{r.referenceNumber}</td>
                        <td className="py-2 text-right tabular-nums">{r.debit > 0 ? formatINR(r.debit) : '—'}</td>
                        <td className="py-2 text-right text-emerald-700 tabular-nums">
                          {r.credit > 0 ? formatINR(r.credit) : '—'}
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">{formatINR(r.runningBalance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: ORDERS */}
        <TabsContent value="orders">
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Order Number</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Order Date</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Salesperson</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Items</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Order Amount</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Order Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No orders recorded for this customer.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-navy-900">{o.orderNumber}</td>
                        <td className="px-4 py-2.5 text-slate-600">{formatDate(o.orderDate)}</td>
                        <td className="px-4 py-2.5 text-slate-700">{o.salesperson}</td>
                        <td className="px-4 py-2.5 text-right">{o.items.length}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatINR(o.grandTotal)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="outline" onClick={() => navigate(`/orders?order=${o.id}`)}>
                            <ExternalLink className="h-3.5 w-3.5" /> View Order Details
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: INVOICES */}
        <TabsContent value="invoices">
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Invoice Number</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Invoice Date</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Source Ref</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Invoice Amount</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Paid Amount</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Pending Amount</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Invoice Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        No invoices generated for this customer.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => {
                      const pending = getInvoiceOutstanding(inv)
                      const status = getInvoiceStatusComputed(inv)
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono font-semibold text-navy-900">{inv.invoiceNumber}</td>
                          <td className="px-4 py-2.5 text-slate-600">{formatDate(inv.invoiceDate)}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">
                            {inv.sourceNumber || inv.orderReference || 'Direct'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatINR(inv.grandTotal)}</td>
                          <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">{formatINR(inv.paidAmount)}</td>
                          <td className="px-4 py-2.5 text-right font-medium text-red-600 tabular-nums">
                            {formatINR(pending)}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <StatusBadge status={status} />
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button size="sm" variant="outline" onClick={() => setPrintInvoice(inv)}>
                              <Printer className="h-3.5 w-3.5" /> Print Invoice
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: LEDGER / STATEMENT */}
        <TabsContent value="ledger" className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <Card>
              <CardContent className="p-3.5">
                <div className="text-xs text-slate-500">Opening Balance</div>
                <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {formatINR(filteredLedger.openingBalance)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5">
                <div className="text-xs text-slate-500">Total Debit</div>
                <div className="mt-1 text-xl font-bold text-navy-900 tabular-nums">
                  {formatINR(filteredLedger.totalDebit)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5">
                <div className="text-xs text-slate-500">Total Credit</div>
                <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                  {formatINR(filteredLedger.totalCredit)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5">
                <div className="text-xs text-slate-500">Closing Balance</div>
                <div className="mt-1 text-xl font-bold text-red-600 tabular-nums">
                  {formatINR(filteredLedger.closingBalance)}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filter & Export Bar */}
          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500">From Date</label>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500">To Date</label>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500">Transaction Type</label>
              <Select value={txType} onChange={(e) => setTxType(e.target.value)} className="w-48">
                <option value="ALL">All Transactions</option>
                <option value="Opening Balance">Opening Balance</option>
                <option value="Sales Invoice">Sales Invoice</option>
                <option value="Payment Received">Payment Received</option>
                <option value="Credit Note">Credit Note</option>
              </Select>
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={handleExportExcel}>
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Export Statement (Excel)
              </Button>
              <Button size="sm" variant="outline" onClick={handleExportPDF}>
                <Download className="h-4 w-4 text-blue-600" /> Export Statement (PDF)
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setStatementPrintOpen(true)
                  setTimeout(() => window.print(), 250)
                }}
              >
                <Printer className="h-4 w-4" /> Print Statement
              </Button>
            </div>
          </div>

          {/* Ledger Table */}
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Transaction Date</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Transaction Type</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Reference Number</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Description</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Debit Amount</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Credit Amount</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLedger.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No ledger transactions match the selected filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{formatDate(r.date)}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <StatusBadge status={r.transactionType} />
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-navy-900 whitespace-nowrap">
                          {r.referenceNumber}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{r.description}</td>
                        <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                          {r.debit > 0 ? formatINR(r.debit) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-emerald-700 tabular-nums">
                          {r.credit > 0 ? formatINR(r.credit) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatINR(r.runningBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Print Individual Invoice Preview */}
      <Dialog open={Boolean(printInvoice)} onOpenChange={(o) => !o && setPrintInvoice(null)}>
        <DialogContent className="max-w-4xl">
          {printInvoice && (
            <>
              <DialogHeader className="no-print">
                <DialogTitle>Print Invoice — {printInvoice.invoiceNumber}</DialogTitle>
                <DialogDescription>{customer.name}</DialogDescription>
              </DialogHeader>
              <div className="no-print flex justify-end gap-2">
                <Button size="sm" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print A4 Invoice
                </Button>
              </div>
              <InvoicePrintView
                invoice={printInvoice}
                customer={customer}
                company={state.companySettings}
                format="a4"
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Printable Ledger Statement Overlay */}
      <Dialog open={statementPrintOpen} onOpenChange={setStatementPrintOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader className="no-print">
            <DialogTitle>Customer Ledger Statement — {customer.name}</DialogTitle>
            <DialogDescription>A4 Printable Account Statement</DialogDescription>
          </DialogHeader>
          <div className="no-print flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={handleExportPDF}>
              <Download className="h-4 w-4" /> Download PDF
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Statement
            </Button>
          </div>
          <div className="print-container space-y-4 rounded-md border border-slate-200 bg-white p-6 text-xs text-slate-900">
            <div className="flex items-start justify-between border-b-2 border-navy-900 pb-3">
              <div>
                <h2 className="text-base font-bold text-navy-900">{state.companySettings.companyName}</h2>
                <p className="text-slate-600">{state.companySettings.address}, {state.companySettings.city}</p>
                <p className="text-slate-600">GSTIN: {state.companySettings.gstin} • Ph: {state.companySettings.phone}</p>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-navy-900">CUSTOMER LEDGER STATEMENT</div>
                <div className="text-slate-600">
                  Period: {fromDate ? formatDate(fromDate) : 'Beginning'} to {toDate ? formatDate(toDate) : 'Present'}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 rounded border border-slate-200 bg-slate-50 p-3">
              <div>
                <div className="font-bold text-slate-900">{customer.name} ({customer.code})</div>
                <div>{customer.billingAddress}</div>
                <div>GSTIN: {customer.gstin || 'Unregistered'} • Ph: {customer.phone}</div>
              </div>
              <div className="space-y-0.5 text-right">
                <div>Opening Balance: <strong>{formatINR(filteredLedger.openingBalance)}</strong></div>
                <div>Total Debit: <strong>{formatINR(filteredLedger.totalDebit)}</strong></div>
                <div>Total Credit: <strong>{formatINR(filteredLedger.totalCredit)}</strong></div>
                <div className="text-sm text-navy-900">Closing Balance: <strong>{formatINR(filteredLedger.closingBalance)}</strong></div>
              </div>
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[11px]">
              <thead>
                <tr className="bg-navy-900 text-white">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Date</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Type</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Ref #</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Description</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Debit</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Credit</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="border border-slate-200 px-2 py-1">{formatDate(r.date)}</td>
                    <td className="border border-slate-200 px-2 py-1">{r.transactionType}</td>
                    <td className="border border-slate-200 px-2 py-1 font-mono">{r.referenceNumber}</td>
                    <td className="border border-slate-200 px-2 py-1">{r.description}</td>
                    <td className="border border-slate-200 px-2 py-1 text-right">{r.debit > 0 ? r.debit.toFixed(2) : '-'}</td>
                    <td className="border border-slate-200 px-2 py-1 text-right">{r.credit > 0 ? r.credit.toFixed(2) : '-'}</td>
                    <td className="border border-slate-200 px-2 py-1 text-right font-semibold">{r.runningBalance.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
