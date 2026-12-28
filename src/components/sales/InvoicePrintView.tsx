import type { CompanySettings, Customer, SalesInvoice } from '@/types/erp'
import { formatDate, formatINR, numberToWordsINR } from '@/lib/formatters'
import { getInvoiceOutstanding } from '@/lib/erp-engine'
import { BrandLogo } from '@/components/shared/BrandLogo'

interface InvoicePrintViewProps {
  invoice: SalesInvoice
  customer?: Customer
  company: CompanySettings
  format: 'a4' | 'thermal'
  pageBreakAfter?: boolean
}

export function InvoicePrintView({ invoice, customer, company, format, pageBreakAfter = false }: InvoicePrintViewProps) {
  const isInterState = invoice.igstTotal > 0
  const outstanding = getInvoiceOutstanding(invoice)
  const totalQty = invoice.items.reduce((sum, it) => sum + it.qty, 0)

  if (format === 'thermal') {
    return (
      <div className="thermal-print-container mx-auto w-[320px] rounded border border-slate-300 bg-white p-4 font-mono text-[11px] text-slate-900 shadow-sm">
        <div className="border-b border-dashed border-slate-400 pb-2 text-center">
          <div className="mb-1 flex justify-center">
            <BrandLogo size="sm" />
          </div>
          <div className="text-sm font-bold text-brand-text">{company.companyName}</div>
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

  // Standard A4 GST Tax Invoice (210mm x 297mm)
  return (
    <div
      className={`print-container mx-auto w-full max-w-[210mm] rounded-md border border-slate-300 bg-white p-5 text-slate-900 shadow-sm print:p-0 ${pageBreakAfter ? 'print:break-after-page' : ''}`}
    >
      {/* Top Header */}
      <div className="flex flex-nowrap items-start justify-between gap-4 border-b-2 border-brand-blue pb-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <BrandLogo size="lg" className="max-w-[96px]" />
          <div className="min-w-0 border-l border-brand-border pl-3">
            <h2 className="text-base font-bold tracking-tight text-brand-blue">{company.companyName}</h2>
            <p className="text-[11px] leading-snug text-slate-600">
              {[company.address, company.city, company.state].filter(Boolean).join(', ')}
              {company.pincode ? ` - ${company.pincode}` : ''}
            </p>
            <p className="text-[11px] text-slate-600">
              <strong>GSTIN:</strong> {company.gstin || '-'}
              {company.drugLicenseNo ? (
                <>
                  {' '}
                  &nbsp;|&nbsp; <strong>DL No:</strong> {company.drugLicenseNo}
                </>
              ) : null}
            </p>
            {(company.phone || company.email) && (
              <p className="text-[11px] text-slate-600">
                {company.phone ? `Ph: ${company.phone}` : ''}
                {company.phone && company.email ? ' \u00A0|\u00A0 ' : ''}
                {company.email ? `Email: ${company.email}` : ''}
              </p>
            )}
          </div>
        </div>
        <div className="shrink-0 whitespace-nowrap text-right">
          <div className="inline-block rounded bg-navy-900 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
            GST Tax Invoice
          </div>
          <div className="mt-0.5 text-[9.5px] font-semibold text-amber-700">A4 PRINT FORMAT</div>
          <div className="mt-1.5 text-[11px] leading-snug">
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
      <div className="mt-2.5 grid grid-cols-1 gap-3 rounded border border-slate-300 p-2.5 sm:grid-cols-2 print:grid-cols-2 text-[11px] leading-snug">
        <div>
          <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">Bill To / Ship To</div>
          <div className="mt-0.5 font-bold text-slate-900">{customer?.name || 'Walk-in Customer'}</div>
          <div className="text-slate-600">{customer?.billingAddress}</div>
          <div className="mt-0.5 text-slate-700">
            <strong>GSTIN:</strong> {customer?.gstin || 'Unregistered / Retail'}
          </div>
          <div className="text-slate-600">
            Contact: {customer?.contactPerson} ({customer?.phone})
          </div>
        </div>
        <div className="space-y-0.5 sm:border-l sm:border-slate-200 sm:pl-3 print:border-l print:border-slate-200 print:pl-3">
          <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">Invoice & Supply Details</div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Place of Supply:</span>
            <strong className="text-right">{invoice.placeOfSupply} (Code: {invoice.placeOfSupplyCode})</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Payment Terms:</span>
            <span>{invoice.paymentTerms}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Order Reference:</span>
            <span className="font-mono">{invoice.orderReference || 'Direct Invoice'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Dispatch Ref:</span>
            <span className="font-mono">{invoice.dispatchReference || '-'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Salesperson:</span>
            <span>{invoice.salesperson}</span>
          </div>
        </div>
      </div>

      {/* Items Table or Surgical Guide Clinical Table */}
      <div className="mt-2.5 overflow-x-auto">
        {invoice.surgicalGuideDetails && invoice.items.length === 0 ? (() => {
          const sg = invoice.surgicalGuideDetails
          const courierAmt = Number(sg.courierCharges || 0)
          const baseAmt = Number(sg.baseAmount ?? Math.max(0, invoice.taxableAmount - courierAmt))
          const taxTotal = invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal
          const baseShare = invoice.taxableAmount > 0 ? baseAmt / invoice.taxableAmount : 1
          const baseIgst = isInterState ? Number((invoice.igstTotal * baseShare).toFixed(2)) : 0
          const baseCgst = !isInterState ? Number((invoice.cgstTotal * baseShare).toFixed(2)) : 0
          const baseSgst = !isInterState ? Number((invoice.sgstTotal * baseShare).toFixed(2)) : 0
          const courierIgst = isInterState ? Number((invoice.igstTotal - baseIgst).toFixed(2)) : 0
          const courierCgst = !isInterState ? Number((invoice.cgstTotal - baseCgst).toFixed(2)) : 0
          const courierSgst = !isInterState ? Number((invoice.sgstTotal - baseSgst).toFixed(2)) : 0
          return (
          <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
            <thead>
              <tr className="bg-navy-900 text-white">
                <th className="border border-slate-300 px-2 py-1.5 text-left">Description & Case Details</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Patient & Doctor</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center">Arch / Sites</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Implant System</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Amount</th>
                {taxTotal > 0 && (isInterState ? (
                  <th className="border border-slate-300 px-2 py-1.5 text-right">IGST</th>
                ) : (
                  <>
                    <th className="border border-slate-300 px-2 py-1.5 text-right">CGST</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right">SGST</th>
                  </>
                ))}
                <th className="border border-slate-300 px-2 py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-200 px-2 py-2">
                  <div className="font-semibold text-slate-900">
                    {sg.productDescription || sg.caseType}
                  </div>
                  <div className="text-[9.5px] text-slate-500">
                    Guide Ref: {invoice.sourceNumber || invoice.orderReference}
                    {sg.hsnCode ? ` • HSN: ${sg.hsnCode}` : ''}
                    {sg.scanReference ? ` • Scan: ${sg.scanReference}` : ''}
                  </div>
                </td>
                <td className="border border-slate-200 px-2 py-2">
                  <div className="font-medium text-slate-900">{sg.patientName || '—'}</div>
                  <div className="text-[9.5px] text-slate-500">Doctor: {sg.doctorName || '—'}</div>
                </td>
                <td className="border border-slate-200 px-2 py-2 text-center">
                  <div>{sg.archType}</div>
                  <div className="text-[9.5px] text-slate-500">{sg.teethCount} Implant Sites</div>
                </td>
                <td className="border border-slate-200 px-2 py-2">{sg.implantSystem}</td>
                <td className="border border-slate-200 px-2 py-2 text-right tabular-nums">
                  {baseAmt.toFixed(2)}
                </td>
                {taxTotal > 0 && (isInterState ? (
                  <td className="border border-slate-200 px-2 py-2 text-right tabular-nums">
                    {baseIgst.toFixed(2)}
                  </td>
                ) : (
                  <>
                    <td className="border border-slate-200 px-2 py-2 text-right tabular-nums">
                      {baseCgst.toFixed(2)}
                    </td>
                    <td className="border border-slate-200 px-2 py-2 text-right tabular-nums">
                      {baseSgst.toFixed(2)}
                    </td>
                  </>
                ))}
                <td className="border border-slate-200 px-2 py-2 text-right font-semibold tabular-nums">
                  {(baseAmt + baseIgst + baseCgst + baseSgst).toFixed(2)}
                </td>
              </tr>
              {courierAmt > 0 && (
                <tr className="bg-slate-50">
                  <td className="border border-slate-200 px-2 py-1.5 font-medium text-slate-800" colSpan={4}>
                    Courier / Dispatch Charges
                  </td>
                  <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                    {courierAmt.toFixed(2)}
                  </td>
                  {taxTotal > 0 && (isInterState ? (
                    <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                      {courierIgst.toFixed(2)}
                    </td>
                  ) : (
                    <>
                      <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                        {courierCgst.toFixed(2)}
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                        {courierSgst.toFixed(2)}
                      </td>
                    </>
                  ))}
                  <td className="border border-slate-200 px-2 py-1.5 text-right font-semibold tabular-nums">
                    {(courierAmt + courierIgst + courierCgst + courierSgst).toFixed(2)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          )
        })() : (
        <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
          <thead>
            <tr className="bg-navy-900 text-white">
              <th className="border border-slate-300 px-1.5 py-1 text-center w-7">#</th>
              <th className="border border-slate-300 px-1.5 py-1 text-left">Product Description & SKU</th>
              <th className="border border-slate-300 px-1.5 py-1 text-center w-16">HSN</th>
              <th className="border border-slate-300 px-1.5 py-1 text-right w-14">Qty</th>
              <th className="border border-slate-300 px-1.5 py-1 text-right w-16">Rate</th>
              <th className="border border-slate-300 px-1.5 py-1 text-right w-11">Disc%</th>
              <th className="border border-slate-300 px-1.5 py-1 text-right w-20">Taxable</th>
              {isInterState ? (
                <th className="border border-slate-300 px-1.5 py-1 text-right w-20">IGST</th>
              ) : (
                <>
                  <th className="border border-slate-300 px-1.5 py-1 text-right w-16">CGST</th>
                  <th className="border border-slate-300 px-1.5 py-1 text-right w-16">SGST</th>
                </>
              )}
              <th className="border border-slate-300 px-1.5 py-1 text-right w-20">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((it, idx) => (
              <tr key={it.id || `${it.sku}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                <td className="border border-slate-200 px-1.5 py-1 text-center tabular-nums">{idx + 1}</td>
                <td className="border border-slate-200 px-1.5 py-1">
                  <div className="font-semibold text-slate-900 leading-tight">{it.productName}</div>
                  <div className="text-[9px] text-slate-500 leading-tight">
                    SKU: {it.sku}
                    {it.batchNumber ? ` • Batch: ${it.batchNumber}` : ''}
                  </div>
                </td>
                <td className="border border-slate-200 px-1.5 py-1 text-center font-mono text-[10px]">{it.hsnCode}</td>
                <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                  {it.qty} {it.uom}
                </td>
                <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums">{it.rate.toFixed(2)}</td>
                <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums">{it.discountPercent}%</td>
                <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums">
                  {it.taxableAmount.toFixed(2)}
                </td>
                {isInterState ? (
                  <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums leading-tight">
                    <div>{it.igstAmount.toFixed(2)}</div>
                    <div className="text-[8.5px] text-slate-500">({it.gstRate}%)</div>
                  </td>
                ) : (
                  <>
                    <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums leading-tight">
                      <div>{it.cgstAmount.toFixed(2)}</div>
                      <div className="text-[8.5px] text-slate-500">({it.gstRate / 2}%)</div>
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1 text-right tabular-nums leading-tight">
                      <div>{it.sgstAmount.toFixed(2)}</div>
                      <div className="text-[8.5px] text-slate-500">({it.gstRate / 2}%)</div>
                    </td>
                  </>
                )}
                <td className="border border-slate-200 px-1.5 py-1 text-right font-semibold tabular-nums">
                  {it.totalAmount.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-semibold text-slate-800">
              <td className="border border-slate-300 px-1.5 py-1 text-center" colSpan={3}>
                Total ({invoice.items.length} Line Items)
              </td>
              <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">{totalQty}</td>
              <td className="border border-slate-300 px-1.5 py-1" colSpan={2}></td>
              <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                {invoice.taxableAmount.toFixed(2)}
              </td>
              {isInterState ? (
                <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                  {invoice.igstTotal.toFixed(2)}
                </td>
              ) : (
                <>
                  <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                    {invoice.cgstTotal.toFixed(2)}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                    {invoice.sgstTotal.toFixed(2)}
                  </td>
                </>
              )}
              <td className="border border-slate-300 px-1.5 py-1 text-right tabular-nums">
                {formatINR(invoice.grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
        )}
      </div>

      {/* Footer Totals & Bank Details */}
      <div className="avoid-break mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-12 print:grid-cols-12 text-[11px]">
        <div className="sm:col-span-7 print:col-span-7 space-y-2">
          <div className="rounded border border-slate-300 bg-slate-50 p-2">
            <div className="text-[9.5px] font-bold uppercase text-slate-500">Amount Chargeable (In Words)</div>
            <div className="mt-0.5 font-semibold text-slate-900">{numberToWordsINR(invoice.grandTotal)}</div>
          </div>

          <div className="rounded border border-slate-300 p-2 text-[10.5px]">
            <div className="font-bold text-slate-800">Company Bank Details</div>
            <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-600">
              <div>Bank: <strong>{company.bankName}</strong></div>
              <div>A/C No: <strong className="font-mono">{company.bankAccountNo}</strong></div>
              <div>IFSC: <strong className="font-mono">{company.ifscCode}</strong></div>
              <div>Branch: {company.bankBranch}</div>
            </div>
          </div>
        </div>

        <div className="sm:col-span-5 print:col-span-5 rounded border border-slate-300 p-2.5 space-y-1">
          {invoice.surgicalGuideDetails && invoice.items.length === 0 ? (
            <>
              <div className="flex justify-between">
                <span className="text-slate-600">Surgical Guide Amount</span>
                <span className="tabular-nums">
                  {formatINR(
                    Number(
                      invoice.surgicalGuideDetails.baseAmount ??
                        Math.max(0, invoice.taxableAmount - Number(invoice.surgicalGuideDetails.courierCharges || 0))
                    )
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Courier Charges</span>
                <span className="tabular-nums">{formatINR(Number(invoice.surgicalGuideDetails.courierCharges || 0))}</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="tabular-nums">{formatINR(invoice.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Discount</span>
                <span className="tabular-nums text-emerald-700">- {formatINR(invoice.totalDiscount)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between border-t border-slate-100 pt-1">
            <span className="font-medium">Taxable Amount</span>
            <span className="font-semibold tabular-nums">{formatINR(invoice.taxableAmount)}</span>
          </div>
          {invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal > 0 ? (
            isInterState ? (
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
            )
          ) : (
            <div className="flex justify-between text-slate-500">
              <span>GST</span>
              <span>Not Applied (₹0.00)</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Round Off</span>
            <span className="tabular-nums">{formatINR(invoice.roundOff)}</span>
          </div>
          <div className="flex justify-between border-t-2 border-navy-900 pt-1 text-xs font-bold text-navy-900">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(invoice.grandTotal)}</span>
          </div>
          <div className="flex justify-between text-[10.5px] text-slate-600 pt-0.5">
            <span>Paid: {formatINR(invoice.paidAmount)}</span>
            <span className="font-semibold text-red-600">Balance: {formatINR(outstanding)}</span>
          </div>
        </div>
      </div>

      {/* Terms & Authorized Signatory */}
      <div className="avoid-break mt-3 grid grid-cols-1 gap-3 border-t border-slate-300 pt-2.5 sm:grid-cols-12 print:grid-cols-12 text-[9.5px]">
        <div className="sm:col-span-8 print:col-span-8">
          <div className="font-bold uppercase text-slate-700">Terms & Conditions</div>
          <pre className="mt-0.5 whitespace-pre-wrap font-sans leading-snug text-slate-600">{company.defaultTerms}</pre>
        </div>
        <div className="sm:col-span-4 print:col-span-4 flex flex-col justify-between text-right">
          <div className="font-bold text-slate-800">For {company.companyName}</div>
          <div className="mt-8 border-t border-slate-300 pt-1 text-slate-600">Authorized Signatory</div>
        </div>
      </div>
    </div>
  )
}
