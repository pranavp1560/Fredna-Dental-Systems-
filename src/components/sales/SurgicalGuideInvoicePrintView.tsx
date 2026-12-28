import type { BankAccount, CompanySettings, Customer, SalesInvoice } from '@/types/erp'
import { formatDate, numberToWordsINR } from '@/lib/formatters'
import { BrandLogo } from '@/components/shared/BrandLogo'

interface SurgicalGuideInvoicePrintViewProps {
  invoice: SalesInvoice
  customer?: Customer
  company: CompanySettings
  bankAccount?: BankAccount
  pageBreakAfter?: boolean
}

function formatArchShort(archType?: string): string {
  if (!archType) return ''
  const lower = archType.toLowerCase()
  if (lower.includes('mand')) return 'MAND'
  if (lower.includes('max')) return 'MAX'
  if (lower.includes('dual')) return 'DUAL ARCH'
  return archType.toUpperCase()
}

function fmtAmount(val: number): string {
  return Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatWordsClean(total: number): string {
  const raw = numberToWordsINR(total)
    .replace(/^INR\s+/i, '')
    .replace(/^Rupees\s+/i, '')
    .trim()
  return `Rupees : ${raw}`
}

/**
 * Classic bordered formal Tax Invoice layout strictly for Surgical Guide invoices,
 * styled with the official Fredna Dental Systems brand palette (#176FA5 / #80C34A / #263746).
 * Regular ERP invoices continue using InvoicePrintView untouched.
 */
export function SurgicalGuideInvoicePrintView({
  invoice,
  customer,
  company,
  bankAccount,
  pageBreakAfter = false,
}: SurgicalGuideInvoicePrintViewProps) {
  const sg = invoice.surgicalGuideDetails
  const isInterState = invoice.igstTotal > 0
  const taxTotal = invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal
  const hasGst = taxTotal > 0

  const courierAmt = Number(sg?.courierCharges || 0)
  const baseAmt = Number(sg?.baseAmount ?? Math.max(0, invoice.taxableAmount - courierAmt))
  const effGstRate = hasGst
    ? Number(
        sg?.gstRate ||
          (invoice.taxableAmount > 0 ? Math.round((taxTotal / invoice.taxableAmount) * 100) : 0)
      )
    : 0

  const baseShare = invoice.taxableAmount > 0 ? baseAmt / invoice.taxableAmount : 1
  const baseIgst = isInterState ? Number((invoice.igstTotal * baseShare).toFixed(2)) : 0
  const baseCgst = !isInterState ? Number((invoice.cgstTotal * baseShare).toFixed(2)) : 0
  const baseSgst = !isInterState ? Number((invoice.sgstTotal * baseShare).toFixed(2)) : 0
  const courierIgst = isInterState ? Number((invoice.igstTotal - baseIgst).toFixed(2)) : 0
  const courierCgst = !isInterState ? Number((invoice.cgstTotal - baseCgst).toFixed(2)) : 0
  const courierSgst = !isInterState ? Number((invoice.sgstTotal - baseSgst).toFixed(2)) : 0

  const displayBankName = bankAccount?.bankName || company.bankName || '—'
  const displayBankBranch = bankAccount?.branchName || company.bankBranch || '—'
  const displayBankAccount = bankAccount?.accountNumber || company.bankAccountNo || '—'
  const displayIfsc = bankAccount?.ifscCode || company.ifscCode || '—'

  const archShort = formatArchShort(sg?.archType)
  const patientLine =
    sg?.patientName && sg.patientName !== 'Clinical Case'
      ? `${sg.patientName.toUpperCase()}${archShort ? ` (${archShort})` : ''}`
      : sg?.doctorName
      ? `DR. ${sg.doctorName.toUpperCase()}${archShort ? ` (${archShort})` : ''}`
      : archShort

  return (
    <div
      className={`print-container mx-auto w-full max-w-[210mm] bg-white p-3 text-[#263746] print:p-0 ${
        pageBreakAfter ? 'print:break-after-page' : ''
      }`}
      style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
    >
      <div className="border-[1.5px] border-[#176FA5] text-[11px] leading-snug text-[#263746]">
        {/* Top Header: Official FDS Logo | Company Details | Copy Checkboxes */}
        <div className="grid grid-cols-12 border-b border-[#176FA5]">
          <div className="col-span-3 flex items-center justify-center border-r border-[#176FA5] bg-white px-2.5 py-2.5">
            <BrandLogo size="lg" className="max-h-[64px] w-auto" />
          </div>

          <div className="col-span-6 flex flex-col items-center justify-center px-3 py-2 text-center">
            <div className="text-[15px] font-bold uppercase tracking-wide text-[#263746]">
              {company.companyName}
            </div>
            <div className="mt-1 text-[9.5px] leading-tight text-[#526273]">
              {[company.address, company.city, company.pincode].filter(Boolean).join(', ')}
            </div>
            {company.phone && (
              <div className="text-[9.5px] leading-tight text-[#526273]">TEL : {company.phone}</div>
            )}
            <div className="mt-0.5 text-[10.5px] font-bold text-[#176FA5]">
              GST TIN NO : {company.gstin || '—'}
            </div>
          </div>

          <div className="col-span-3 flex items-center justify-center border-l border-[#176FA5] p-2">
            <table className="w-full border-collapse border border-[#176FA5] text-[7.5px]">
              <tbody>
                <tr>
                  <td className="w-5 border border-[#176FA5] bg-[#F0F6FA] px-1 py-1 text-center font-bold text-[#80C34A]">
                    ✓
                  </td>
                  <td className="border border-[#176FA5] bg-[#F0F6FA] px-1.5 py-1 text-center font-bold text-[#263746]">
                    Original for Recipient
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#176FA5] px-1 py-1 text-center">&nbsp;</td>
                  <td className="border border-[#176FA5] px-1.5 py-1 text-center text-[#526273]">
                    Duplicate for Transporter
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#176FA5] px-1 py-1 text-center">&nbsp;</td>
                  <td className="border border-[#176FA5] px-1.5 py-1 text-center text-[#526273]">
                    Triplicate for Supplier
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Tax Invoice Bar */}
        <div className="border-b border-[#176FA5] bg-[#176FA5] py-1 text-center text-[13px] font-bold tracking-wide text-white">
          Tax Invoice
        </div>

        {/* Invoice Metadata */}
        <div className="border-b border-[#176FA5] px-3 py-1.5 text-[10.5px]">
          <div className="grid grid-cols-[95px_12px_1fr] gap-y-0.5">
            <span className="font-bold text-[#176FA5]">Invoice No</span>
            <span className="text-[#176FA5]">:</span>
            <span className="font-bold text-[#263746]">{invoice.invoiceNumber}</span>

            <span className="font-bold text-[#176FA5]">Invoice date</span>
            <span className="text-[#176FA5]">:</span>
            <span>{formatDate(invoice.invoiceDate)}</span>

            <span className="font-bold text-[#176FA5]">State</span>
            <span className="text-[#176FA5]">:</span>
            <span>{invoice.placeOfSupply || company.state}</span>
          </div>
        </div>

        {/* Bill to Party Bar */}
        <div className="border-b border-[#176FA5] bg-[#E1EEF6] py-0.5 text-center text-[12px] font-bold text-[#263746]">
          Bill to Party
        </div>

        {/* Bill to Party Details */}
        <div className="border-b border-[#176FA5] px-3 py-1.5 text-[10.5px]">
          <div className="grid grid-cols-12 gap-y-0.5">
            <div className="col-span-2 font-bold text-[#176FA5]">Name</div>
            <div className="col-span-10 font-bold uppercase text-[#263746]">
              {customer?.name || 'Walk-in Customer'}
            </div>

            <div className="col-span-2 font-bold text-[#176FA5]">Address</div>
            <div className="col-span-10">
              {[customer?.billingAddress, customer?.city].filter(Boolean).join(', ') || '—'}
            </div>

            <div className="col-span-2 font-bold text-[#176FA5]">GST No</div>
            <div className="col-span-5">{customer?.gstin || '—'}</div>
            <div className="col-span-5">
              {customer?.stateCode ? (
                <>
                  <span className="font-bold text-[#176FA5]">State Code : </span>
                  {customer.stateCode}
                </>
              ) : null}
            </div>

            <div className="col-span-2 font-bold text-[#176FA5]">State</div>
            <div className="col-span-10 uppercase">
              : {customer?.state || invoice.placeOfSupply || '—'}
            </div>
          </div>
        </div>

        {/* Line Items Table (tall ruled columns matching formal printed sheet) */}
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="bg-[#176FA5] text-[10px] font-bold text-white">
              <th
                className="w-[42px] border-b border-r border-white/40 px-1 py-1 text-center"
                rowSpan={2}
              >
                S. No.
              </th>
              <th
                className="border-b border-r border-white/40 px-2 py-1 text-center"
                rowSpan={2}
              >
                Product Description
              </th>
              <th
                className="w-[74px] border-b border-r border-white/40 px-1 py-1 text-center"
                rowSpan={2}
              >
                HSN code
              </th>
              <th
                className="w-[82px] border-b border-r border-white/40 px-1.5 py-1 text-center"
                rowSpan={2}
              >
                Taxable Value
              </th>
              {isInterState ? (
                <th className="border-b border-r border-white/40 px-1 py-0.5 text-center" colSpan={2}>
                  IGST
                </th>
              ) : (
                <>
                  <th
                    className="border-b border-r border-white/40 px-1 py-0.5 text-center"
                    colSpan={2}
                  >
                    CGST
                  </th>
                  <th
                    className="border-b border-r border-white/40 px-1 py-0.5 text-center"
                    colSpan={2}
                  >
                    SGST
                  </th>
                </>
              )}
              <th
                className="w-[82px] border-b border-[#176FA5] px-1.5 py-1 text-center"
                rowSpan={2}
              >
                Total
              </th>
            </tr>
            <tr className="bg-[#176FA5] text-[9px] font-bold text-white">
              {isInterState ? (
                <>
                  <th className="w-[40px] border-b border-r border-white/40 px-1 py-0.5 text-center">
                    Rate
                  </th>
                  <th className="w-[68px] border-b border-r border-white/40 px-1 py-0.5 text-center">
                    Amount
                  </th>
                </>
              ) : (
                <>
                  <th className="w-[34px] border-b border-r border-white/40 px-1 py-0.5 text-center">
                    Rate
                  </th>
                  <th className="w-[62px] border-b border-r border-white/40 px-1 py-0.5 text-center">
                    Amount
                  </th>
                  <th className="w-[34px] border-b border-r border-white/40 px-1 py-0.5 text-center">
                    Rate
                  </th>
                  <th className="w-[62px] border-b border-r border-white/40 px-1 py-0.5 text-center">
                    Amount
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {/* Primary Surgical Guide Item Row */}
            <tr>
              <td className="border-r border-[#176FA5] px-1 pt-3 text-center align-top">1</td>
              <td className="border-r border-[#176FA5] px-3 pt-3 text-center align-top">
                <div className="font-bold uppercase text-[#263746]">
                  {sg?.productDescription || sg?.caseType || 'DENTAL IMPLANT SURGICAL GUIDE'}
                </div>
                {patientLine && (
                  <div className="mt-0.5 font-bold uppercase text-[#176FA5]">{patientLine}</div>
                )}
              </td>
              <td className="border-r border-[#176FA5] px-1 pt-3 text-center align-top font-bold">
                {sg?.hsnCode || '999312'}
              </td>
              <td className="border-r border-[#176FA5] px-2 pt-3 text-right align-top font-bold tabular-nums">
                {fmtAmount(baseAmt)}
              </td>
              {isInterState ? (
                <>
                  <td className="border-r border-[#176FA5] px-1 pt-3 text-center align-top tabular-nums">
                    {hasGst ? `${effGstRate}%` : ''}
                  </td>
                  <td className="border-r border-[#176FA5] px-1.5 pt-3 text-right align-top tabular-nums">
                    {hasGst ? fmtAmount(baseIgst) : '-'}
                  </td>
                </>
              ) : (
                <>
                  <td className="border-r border-[#176FA5] px-1 pt-3 text-center align-top tabular-nums">
                    {hasGst ? `${effGstRate / 2}%` : ''}
                  </td>
                  <td className="border-r border-[#176FA5] px-1.5 pt-3 text-right align-top tabular-nums">
                    {hasGst ? fmtAmount(baseCgst) : '-'}
                  </td>
                  <td className="border-r border-[#176FA5] px-1 pt-3 text-center align-top tabular-nums">
                    {hasGst ? `${effGstRate / 2}%` : ''}
                  </td>
                  <td className="border-r border-[#176FA5] px-1.5 pt-3 text-right align-top tabular-nums">
                    {hasGst ? fmtAmount(baseSgst) : '-'}
                  </td>
                </>
              )}
              <td className="px-2 pt-3 text-right align-top font-bold tabular-nums text-[#263746]">
                {fmtAmount(baseAmt + baseIgst + baseCgst + baseSgst)}
              </td>
            </tr>

            {/* Courier Charges Row (explicitly separated) */}
            {courierAmt > 0 && (
              <tr>
                <td className="border-r border-[#176FA5] px-1 pt-8 text-center align-top">&nbsp;</td>
                <td className="border-r border-[#176FA5] px-3 pt-8 text-center align-top font-bold uppercase text-[#263746]">
                  COURIER CHARGES
                </td>
                <td className="border-r border-[#176FA5] px-1 pt-8 text-center align-top">&nbsp;</td>
                <td className="border-r border-[#176FA5] px-2 pt-8 text-right align-top font-bold tabular-nums">
                  {fmtAmount(courierAmt)}
                </td>
                {isInterState ? (
                  <>
                    <td className="border-r border-[#176FA5] px-1 pt-8 text-center align-top tabular-nums">
                      {hasGst ? `${effGstRate}%` : ''}
                    </td>
                    <td className="border-r border-[#176FA5] px-1.5 pt-8 text-right align-top tabular-nums">
                      {hasGst ? fmtAmount(courierIgst) : ''}
                    </td>
                  </>
                ) : (
                  <>
                    <td className="border-r border-[#176FA5] px-1 pt-8 text-center align-top tabular-nums">
                      {hasGst ? `${effGstRate / 2}%` : ''}
                    </td>
                    <td className="border-r border-[#176FA5] px-1.5 pt-8 text-right align-top tabular-nums">
                      {hasGst ? fmtAmount(courierCgst) : ''}
                    </td>
                    <td className="border-r border-[#176FA5] px-1 pt-8 text-center align-top tabular-nums">
                      {hasGst ? `${effGstRate / 2}%` : ''}
                    </td>
                    <td className="border-r border-[#176FA5] px-1.5 pt-8 text-right align-top tabular-nums">
                      {hasGst ? fmtAmount(courierSgst) : ''}
                    </td>
                  </>
                )}
                <td className="px-2 pt-8 text-right align-top font-bold tabular-nums text-[#263746]">
                  {fmtAmount(courierAmt + courierIgst + courierCgst + courierSgst)}
                </td>
              </tr>
            )}

            {/* Tall empty ruled spacer matching formal printed invoice */}
            <tr className="h-[220px] print:h-[260px]">
              <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
              <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
              <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
              <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
              {isInterState ? (
                <>
                  <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
                  <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
                </>
              ) : (
                <>
                  <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
                  <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
                  <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
                  <td className="border-b border-r border-[#176FA5]">&nbsp;</td>
                </>
              )}
              <td className="border-b border-[#176FA5]">&nbsp;</td>
            </tr>
          </tbody>
        </table>

        {/* Amount in Words + Tax Summary */}
        <div className="grid grid-cols-12 border-b border-[#176FA5]">
          <div className="col-span-7 flex flex-col border-r border-[#176FA5]">
            <div className="border-b border-[#176FA5] bg-[#E1EEF6] px-2 py-0.5 text-center text-[10.5px] font-bold text-[#263746]">
              Total Invoice amount in words
            </div>
            <div className="flex flex-1 items-center px-3 py-3 text-[11px] font-bold text-[#263746]">
              {formatWordsClean(invoice.grandTotal)}
            </div>
          </div>

          <div className="col-span-5 text-[10.5px]">
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="border-b border-r border-[#176FA5] px-2 py-0.5 font-bold text-[#176FA5]">
                    Total Amount before Tax
                  </td>
                  <td className="w-[82px] border-b border-[#176FA5] px-2 py-0.5 text-right font-bold tabular-nums">
                    {fmtAmount(invoice.taxableAmount)}
                  </td>
                </tr>
                {isInterState ? (
                  <tr>
                    <td className="border-b border-r border-[#176FA5] px-2 py-0.5 font-bold text-[#176FA5]">
                      Add: IGST
                    </td>
                    <td className="border-b border-[#176FA5] px-2 py-0.5 text-right font-bold tabular-nums">
                      {fmtAmount(invoice.igstTotal)}
                    </td>
                  </tr>
                ) : (
                  <>
                    <tr>
                      <td className="border-b border-r border-[#176FA5] px-2 py-0.5 font-bold text-[#176FA5]">
                        Add: CGST
                      </td>
                      <td className="border-b border-[#176FA5] px-2 py-0.5 text-right font-bold tabular-nums">
                        {fmtAmount(invoice.cgstTotal)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border-b border-r border-[#176FA5] px-2 py-0.5 font-bold text-[#176FA5]">
                        Add: SGST
                      </td>
                      <td className="border-b border-[#176FA5] px-2 py-0.5 text-right font-bold tabular-nums">
                        {fmtAmount(invoice.sgstTotal)}
                      </td>
                    </tr>
                  </>
                )}
                <tr>
                  <td className="border-b border-r border-[#176FA5] px-2 py-0.5 font-bold text-[#176FA5]">
                    Total Tax Amount
                  </td>
                  <td className="border-b border-[#176FA5] px-2 py-0.5 text-right font-bold tabular-nums">
                    {fmtAmount(taxTotal)}
                  </td>
                </tr>
                <tr className="bg-[#E1EEF6]">
                  <td className="border-r border-[#176FA5] px-2 py-0.5 font-bold text-[#263746]">
                    Total Amount after Tax:
                  </td>
                  <td className="px-2 py-0.5 text-right font-bold tabular-nums text-[#263746]">
                    {fmtAmount(invoice.grandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom 3-Column Footer: Bank Details | Common Seal | Authorised Signatory */}
        <div className="grid grid-cols-12">
          <div className="col-span-5 flex flex-col border-r border-[#176FA5]">
            <div className="border-b border-[#176FA5] bg-[#E1EEF6] px-2 py-0.5 text-center text-[10.5px] font-bold text-[#263746]">
              Bank Details
            </div>
            <div className="space-y-1.5 px-2.5 py-2 text-[10.5px] font-bold uppercase text-[#263746]">
              <div>{displayBankName}</div>
              <div>BRANCH : {displayBankBranch}</div>
              <div>Bank A/C : {displayBankAccount}</div>
              <div>Bank IFSC : {displayIfsc}</div>
            </div>
          </div>

          <div className="col-span-2 flex flex-col justify-end border-r border-[#176FA5]">
            <div className="flex-1">&nbsp;</div>
            <div className="border-t border-[#176FA5] bg-[#F0F6FA] py-1 text-center text-[10.5px] font-bold text-[#263746]">
              Common Seal
            </div>
          </div>

          <div className="col-span-5 flex flex-col justify-between text-center">
            <div className="border-b border-[#176FA5] bg-[#F0F6FA] px-2 py-1 text-[9.5px] text-slate-700">
              Certified that the particulars given above are true and correct
            </div>
            <div className="px-2 pt-2 text-[11px] font-bold uppercase text-[#263746]">
              {company.companyName}
            </div>
            <div className="min-h-[68px]">&nbsp;</div>
            <div className="border-t border-[#176FA5] bg-[#F0F6FA] py-1 text-[10.5px] font-bold text-[#263746]">
              Authorised signatory
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
