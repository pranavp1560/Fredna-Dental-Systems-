import type { CompanySettings, Customer, SalesInvoice } from '@/types/erp'
import { formatDate, formatINR, numberToWordsINR } from '@/lib/formatters'
import { getInvoiceOutstanding } from '@/lib/erp-engine'

interface InvoicePrintViewProps {
  invoice: SalesInvoice
  customer?: Customer
  company: CompanySettings
  format: 'a4' | 'thermal'
}

export function InvoicePrintView({ invoice, customer, company, format }: InvoicePrintViewProps) {
  const isInterState = invoice.igstTotal > 0
  const outstanding = getInvoiceOutstanding(invoice)

  if (format === 'thermal') {
    return (
      <div className="thermal-print-container mx-auto w-[320px] rounded border border-slate-300 bg-white p-4 font-mono text-[11px] text-slate-900 shadow-sm">
        <div className="border-b border-dashed border-slate-400 pb-2 text-center">
          <div className="text-sm font-bold">{company.companyName}</div>
          <div className="text-[10px]">{company.address}, {company.city}</div>
          <div className="text-[10px]">GSTIN: {company.gstin}</div>
          <div className="mt-1 font-bold uppercase tracking-wider">*** GST TAX INVOICE (DEMO) ***</div>
        </div>

        <div className="border-b border-dashed border-slate-400 py-2 text-[10px] space-y-0.5">
          <div className="flex justify-between">
            <span>Inv No:</span>
            <strong>{invoice.invoiceNumber}</strong>
          </div>
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{formatDate(invoice.invoiceDate)}</span>
          </div>
          <div>Party: <strong>{customer?.name || 'Walk-in'}</strong></div>
          {customer?.gstin && <div>Party GSTIN: {customer.gstin}</div>}
          <div>Supply: {invoice.placeOfSupply} ({invoice.placeOfSupplyCode})</div>
        </div>

        <table className="w-full border-b border-dashed border-slate-400 py-2 text-[10px]">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="py-1">Item</th>
              <th className="py-1 text-right">Qty</th>
              <th className="py-1 text-right">Rate</th>
              <th className="py-1 text-right">Amt</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((it) => (
              <tr key={it.id}>
                <td className="py-1 pr-1">
                  <div>{it.productName.slice(0, 26)}</div>
                  <div className="text-[9px] text-slate-500">HSN {it.hsnCode} | GST {it.gstRate}%</div>
                </td>
                <td className="py-1 text-right align-top">{it.qty}</td>
                <td className="py-1 text-right align-top">{it.rate}</td>
                <td className="py-1 text-right align-top font-semibold">{it.totalAmount.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-1 border-b border-dashed border-slate-400 py-2 text-[10px]">
          <div className="flex justify-between">
            <span>Taxable Value</span>
            <span>{formatINR(invoice.taxableAmount)}</span>
          </div>
          {isInterState ? (
            <div className="flex justify-between">
              <span>IGST</span>
              <span>{formatINR(invoice.igstTotal)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between">
                <span>CGST</span>
                <span>{formatINR(invoice.cgstTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST</span>
                <span>{formatINR(invoice.sgstTotal)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-xs font-bold pt-1 border-t border-slate-300">
            <span>GRAND TOTAL</span>
            <span>{formatINR(invoice.grandTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Paid / Balance</span>
            <span>{formatINR(invoice.paidAmount)} / {formatINR(outstanding)}</span>
          </div>
        </div>

        <div className="pt-2 text-center text-[9px] text-slate-600">
          <div>UPI: {company.upiId}</div>
          <div className="mt-1 font-semibold">Thank you for choosing Fredna Dental Systems!</div>
          <div>Demo Thermal Print Format</div>
        </div>
      </div>
    )
  }

  // Standard A4 GST Tax Invoice
  return (
    <div className="print-container mx-auto max-w-[820px] rounded-md border border-slate-300 bg-white p-6 text-slate-900 shadow-sm">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy-900 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-lg font-bold text-white">
            FD
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-navy-900">{company.companyName}</h2>
            <p className="text-xs text-slate-600">
              {company.address}, {company.city}, {company.state} - {company.pincode}
            </p>
            <p className="text-xs text-slate-600">
              <strong>GSTIN:</strong> {company.gstin} &nbsp;|&nbsp; <strong>DL No:</strong> {company.drugLicenseNo}
            </p>
            <p className="text-xs text-slate-600">
              Ph: {company.phone} &nbsp;|&nbsp; Email: {company.email}
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="inline-block rounded bg-navy-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
            GST Tax Invoice
          </div>
          <div className="mt-1 text-[10px] font-semibold text-amber-700">DEMO PRESENTATION COPY</div>
          <div className="mt-2 text-xs">
            <div>
              <span className="text-slate-500">Invoice No: </span>
              <strong className="font-mono text-navy-900">{invoice.invoiceNumber}</strong>
            </div>
            <div>
              <span className="text-slate-500">Date: </span>
              <strong>{formatDate(invoice.invoiceDate)}</strong>
            </div>
            <div>
              <span className="text-slate-500">Due Date: </span>
              <span>{formatDate(invoice.dueDate)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Billing & Dispatch Info */}
      <div className="mt-4 grid grid-cols-1 gap-4 border border-slate-200 rounded-md p-3 sm:grid-cols-2 text-xs">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Bill To / Ship To</div>
          <div className="mt-1 font-bold text-slate-900">{customer?.name || 'Walk-in Customer'}</div>
          <div className="text-slate-600">{customer?.billingAddress}</div>
          <div className="mt-1 text-slate-700">
            <strong>GSTIN:</strong> {customer?.gstin || 'Unregistered / Retail'}
          </div>
          <div className="text-slate-600">
            Contact: {customer?.contactPerson} ({customer?.phone})
          </div>
        </div>
        <div className="sm:border-l sm:border-slate-200 sm:pl-4 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Invoice & Supply Details</div>
          <div className="flex justify-between">
            <span className="text-slate-500">Place of Supply:</span>
            <strong>{invoice.placeOfSupply} (Code: {invoice.placeOfSupplyCode})</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Payment Terms:</span>
            <span>{invoice.paymentTerms}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Order Reference:</span>
            <span className="font-mono">{invoice.orderReference || 'Direct Invoice'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Dispatch Ref:</span>
            <span className="font-mono">{invoice.dispatchReference || '-'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Salesperson:</span>
            <span>{invoice.salesperson}</span>
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse border border-slate-300 text-[11px]">
          <thead>
            <tr className="bg-navy-900 text-white">
              <th className="border border-slate-300 px-2 py-1.5 text-center">#</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Product Description & SKU</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center">HSN</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Qty</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Rate</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Disc%</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Taxable</th>
              {isInterState ? (
                <th className="border border-slate-300 px-2 py-1.5 text-right">IGST</th>
              ) : (
                <>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">CGST</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">SGST</th>
                </>
              )}
              <th className="border border-slate-300 px-2 py-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((it, idx) => (
              <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                <td className="border border-slate-200 px-2 py-1.5 text-center">{idx + 1}</td>
                <td className="border border-slate-200 px-2 py-1.5">
                  <div className="font-semibold text-slate-900">{it.productName}</div>
                  <div className="text-[10px] text-slate-500">
                    SKU: {it.sku}
                    {it.batchNumber ? ` • Batch: ${it.batchNumber}` : ''}
                  </div>
                </td>
                <td className="border border-slate-200 px-2 py-1.5 text-center font-mono">{it.hsnCode}</td>
                <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                  {it.qty} {it.uom}
                </td>
                <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">{it.rate.toFixed(2)}</td>
                <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">{it.discountPercent}%</td>
                <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                  {it.taxableAmount.toFixed(2)}
                </td>
                {isInterState ? (
                  <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                    {it.igstAmount.toFixed(2)}
                    <div className="text-[9px] text-slate-500">({it.gstRate}%)</div>
                  </td>
                ) : (
                  <>
                    <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                      {it.cgstAmount.toFixed(2)}
                      <div className="text-[9px] text-slate-500">({it.gstRate / 2}%)</div>
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                      {it.sgstAmount.toFixed(2)}
                      <div className="text-[9px] text-slate-500">({it.gstRate / 2}%)</div>
                    </td>
                  </>
                )}
                <td className="border border-slate-200 px-2 py-1.5 text-right font-semibold tabular-nums">
                  {it.totalAmount.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer Totals & Bank Details */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 text-xs">
        <div className="sm:col-span-7 space-y-3">
          <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Amount Chargeable (In Words)</div>
            <div className="mt-0.5 font-semibold text-slate-900">{numberToWordsINR(invoice.grandTotal)}</div>
          </div>

          <div className="rounded border border-slate-200 p-2.5 text-[11px]">
            <div className="font-bold text-slate-800">Company Bank Details (Demo Placeholder)</div>
            <div className="mt-1 grid grid-cols-2 gap-1 text-slate-600">
              <div>Bank: <strong>{company.bankName}</strong></div>
              <div>A/C No: <strong className="font-mono">{company.bankAccountNo}</strong></div>
              <div>IFSC: <strong className="font-mono">{company.ifscCode}</strong></div>
              <div>Branch: {company.bankBranch}</div>
            </div>
          </div>
        </div>

        <div className="sm:col-span-5 rounded border border-slate-200 p-3 space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-600">Subtotal</span>
            <span className="tabular-nums">{formatINR(invoice.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Total Discount</span>
            <span className="tabular-nums text-emerald-700">- {formatINR(invoice.totalDiscount)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-1">
            <span className="font-medium">Taxable Amount</span>
            <span className="font-semibold tabular-nums">{formatINR(invoice.taxableAmount)}</span>
          </div>
          {isInterState ? (
            <div className="flex justify-between">
              <span className="text-slate-600">IGST</span>
              <span className="tabular-nums">{formatINR(invoice.igstTotal)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between">
                <span className="text-slate-600">CGST</span>
                <span className="tabular-nums">{formatINR(invoice.cgstTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">SGST</span>
                <span className="tabular-nums">{formatINR(invoice.sgstTotal)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Round Off</span>
            <span className="tabular-nums">{formatINR(invoice.roundOff)}</span>
          </div>
          <div className="flex justify-between border-t-2 border-navy-900 pt-1.5 text-sm font-bold text-navy-900">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(invoice.grandTotal)}</span>
          </div>
          <div className="flex justify-between text-[11px] text-slate-600 pt-1">
            <span>Paid: {formatINR(invoice.paidAmount)}</span>
            <span className="font-semibold text-red-600">Balance: {formatINR(outstanding)}</span>
          </div>
        </div>
      </div>

      {/* Terms & Authorized Signatory */}
      <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-3 sm:grid-cols-12 text-[10px]">
        <div className="sm:col-span-8">
          <div className="font-bold uppercase text-slate-700">Terms & Conditions</div>
          <pre className="mt-1 whitespace-pre-wrap font-sans text-slate-600">{company.defaultTerms}</pre>
        </div>
        <div className="sm:col-span-4 flex flex-col justify-between text-right">
          <div className="font-bold text-slate-800">For {company.companyName}</div>
          <div className="mt-10 border-t border-slate-300 pt-1 text-slate-600">Authorized Signatory</div>
        </div>
      </div>
    </div>
  )
}
