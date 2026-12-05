import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { CompanySettings, Customer, SalesInvoice } from '@/types/erp'
import { formatDate, numberToWordsINR } from '@/lib/formatters'

/**
 * Exports any array of flat objects to a real .xlsx Excel workbook.
 */
export function exportToExcel<T extends object>(rows: T[], filename: string, sheetName = 'Report') {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31))
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  XLSX.writeFile(workbook, safeName)
}

/**
 * Parses an uploaded Excel/CSV file into JSON rows.
 */
export async function parseExcelFile(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const firstSheet = workbook.SheetNames[0]
  if (!firstSheet) return []
  return XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet])
}

/**
 * Generates and downloads an A4 GST Tax Invoice PDF using jsPDF.
 */
export function downloadInvoicePDF(
  invoice: SalesInvoice,
  customer: Customer | undefined,
  company: CompanySettings
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  // Header band
  doc.setFillColor(15, 27, 56) // Deep Navy
  doc.rect(0, 0, pageWidth, 28, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(company.companyName, 14, 12)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(`${company.address}, ${company.city}, ${company.state} - ${company.pincode}`, 14, 18)
  doc.text(`GSTIN: ${company.gstin}  |  Ph: ${company.phone}  |  ${company.email}`, 14, 23)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('TAX INVOICE', pageWidth - 14, 13, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text('DEMO PRESENTATION DOCUMENT', pageWidth - 14, 20, { align: 'right' })

  // Meta & Party Boxes
  doc.setTextColor(15, 23, 42)
  doc.setDrawColor(203, 213, 225)
  doc.rect(14, 33, 92, 34)
  doc.rect(108, 33, 88, 34)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('BILL TO / SHIP TO:', 17, 39)
  doc.setFontSize(9.5)
  doc.text(customer?.name || 'Walk-in Customer', 17, 44)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  const billAddr = doc.splitTextToSize(customer?.billingAddress || '-', 85)
  doc.text(billAddr, 17, 49)
  doc.text(`GSTIN: ${customer?.gstin || 'Unregistered'}`, 17, 60)
  doc.text(`Ph: ${customer?.phone || '-'}`, 17, 64.5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text(`Invoice No: ${invoice.invoiceNumber}`, 111, 39)
  doc.setFont('helvetica', 'normal')
  doc.text(`Invoice Date: ${formatDate(invoice.invoiceDate)}`, 111, 44)
  doc.text(`Due Date: ${formatDate(invoice.dueDate)}`, 111, 49)
  doc.text(`Place of Supply: ${invoice.placeOfSupply} (${invoice.placeOfSupplyCode})`, 111, 54)
  doc.text(`Order Ref: ${invoice.orderReference || '-'}`, 111, 59)
  doc.text(`Payment Terms: ${invoice.paymentTerms}`, 111, 64)

  const isInterState = invoice.igstTotal > 0

  autoTable(doc, {
    startY: 70,
    head: [
      isInterState
        ? ['#', 'Product / SKU', 'HSN', 'Qty', 'Rate', 'Disc%', 'Taxable', 'IGST', 'Total']
        : ['#', 'Product / SKU', 'HSN', 'Qty', 'Rate', 'Disc%', 'Taxable', 'CGST', 'SGST', 'Total'],
    ],
    body: invoice.items.map((it, idx) => {
      const base = [
        idx + 1,
        `${it.productName} (${it.sku}${it.batchNumber ? ` | ${it.batchNumber}` : ''})`,
        it.hsnCode,
        `${it.qty} ${it.uom}`,
        it.rate.toFixed(2),
        `${it.discountPercent}%`,
        it.taxableAmount.toFixed(2),
      ]
      if (isInterState) {
        return [...base, it.igstAmount.toFixed(2), it.totalAmount.toFixed(2)]
      }
      return [...base, it.cgstAmount.toFixed(2), it.sgstAmount.toFixed(2), it.totalAmount.toFixed(2)]
    }),
    styles: { fontSize: 7.2, cellPadding: 1.6 },
    headStyles: { fillColor: [15, 27, 56], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  })

  let finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5
  const pageHeight = doc.internal.pageSize.getHeight()
  if (finalY + 62 > pageHeight - 10) {
    doc.addPage()
    finalY = 16
  }

  // Summary block
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('Amount in Words:', 14, finalY)
  doc.setFont('helvetica', 'normal')
  const words = doc.splitTextToSize(numberToWordsINR(invoice.grandTotal), 105)
  doc.text(words, 14, finalY + 5)

  doc.setFont('helvetica', 'bold')
  doc.text('Bank Details (Placeholder):', 14, finalY + 17)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`${company.bankName} | A/C: ${company.bankAccountNo}`, 14, finalY + 21.5)
  doc.text(`IFSC: ${company.ifscCode} | Branch: ${company.bankBranch}`, 14, finalY + 26)

  // Right Totals Box
  const tx = 132
  doc.setFontSize(8.5)
  const rows: Array<[string, string, boolean?]> = [
    ['Subtotal:', `INR ${invoice.subtotal.toFixed(2)}`],
    ['Discount:', `- INR ${invoice.totalDiscount.toFixed(2)}`],
    ['Taxable Value:', `INR ${invoice.taxableAmount.toFixed(2)}`],
    ...(isInterState
      ? [['IGST:', `INR ${invoice.igstTotal.toFixed(2)}`] as [string, string]]
      : [
          ['CGST:', `INR ${invoice.cgstTotal.toFixed(2)}`] as [string, string],
          ['SGST:', `INR ${invoice.sgstTotal.toFixed(2)}`] as [string, string],
        ]),
    ['Round Off:', `INR ${invoice.roundOff.toFixed(2)}`],
    ['Grand Total:', `INR ${invoice.grandTotal.toFixed(2)}`, true],
  ]

  rows.forEach(([label, val, bold], idx) => {
    const y = finalY + idx * 5
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.text(label, tx, y)
    doc.text(val, pageWidth - 14, y, { align: 'right' })
  })

  // Terms & Signature
  const sigY = Math.min(Math.max(finalY + 38, 248), pageHeight - 28)
  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'bold')
  doc.text('Terms & Conditions:', 14, sigY)
  doc.setFont('helvetica', 'normal')
  doc.text(doc.splitTextToSize(company.defaultTerms, 110), 14, sigY + 4)

  doc.setFont('helvetica', 'bold')
  doc.text(`For ${company.companyName}`, pageWidth - 14, sigY, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text('Authorized Signatory', pageWidth - 14, sigY + 16, { align: 'right' })

  doc.save(`${invoice.invoiceNumber}.pdf`)
}

/**
 * Generates simulated Tally-compatible XML voucher export.
 */
export function downloadTallyXML(invoices: SalesInvoice[], customers: Customer[], companyName: string) {
  const customerMap = new Map(customers.map((c) => [c.id, c.name]))
  const vouchersXml = invoices
    .slice(0, 50)
    .map(
      (inv) => `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER VCHTYPE="Sales" ACTION="Create">
        <DATE>${inv.invoiceDate.replace(/-/g, '')}</DATE>
        <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${inv.invoiceNumber}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${(customerMap.get(inv.customerId) || 'Sundry Debtor').replace(/&/g, '&amp;')}</PARTYLEDGERNAME>
        <NARRATION>Demo ERP Export - Order ${inv.orderReference || 'Direct'}</NARRATION>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${(customerMap.get(inv.customerId) || 'Sundry Debtor').replace(/&/g, '&amp;')}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
          <AMOUNT>-${inv.grandTotal.toFixed(2)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Dental Goods Sales</LEDGERNAME>
          <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
          <AMOUNT>${inv.taxableAmount.toFixed(2)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
      </VOUCHER>
    </TALLYMESSAGE>`
    )
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${companyName.replace(/&/g, '&amp;')}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${vouchersXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`

  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `fredna-tally-vouchers-demo.xml`
  a.click()
  URL.revokeObjectURL(url)
}
