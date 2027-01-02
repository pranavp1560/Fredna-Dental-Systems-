import * as XLSX from 'xlsx'
import XLSXStyle from 'xlsx-js-style'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { BankAccount, CompanySettings, Customer, ImportFeedRowSnapshot, ImportType, SalesInvoice } from '@/types/erp'
import type { CustomerLedgerRow } from '@/lib/erp-engine'
import { formatDate, numberToWordsINR } from '@/lib/formatters'
import { FDS_LOGO_ASPECT_RATIO, FDS_LOGO_PDF_DATA_URL } from '@/lib/brand-assets'
import { sanitizeFilename, sanitizeSpreadsheetRows, validateSpreadsheetUpload } from '@/lib/security'

const TEMPLATE_HEADER_BG = '176FA5' // Fredna Dental Primary Blue
const TEMPLATE_HEADER_BORDER = '0F4C75'
const INSTRUCTIONS_HEADER_BG = '263746' // Dark Slate
const INSTRUCTIONS_HEADER_BORDER = '182430'
const DATA_CELL_BORDER = 'CBD5E1'

interface StyledSheetOptions {
  headerBg?: string
  headerBorder?: string
  zebraRows?: boolean
}

/**
 * Builds a styled worksheet where the full header row is visually highlighted
 * (brand fill, bold white text, borders, taller row height) and columns are auto-sized.
 */
function createStyledHeaderWorksheet<T extends object>(
  rows: T[],
  options: StyledSheetOptions = {}
): XLSXStyle.WorkSheet {
  const safeRows = sanitizeSpreadsheetRows(rows)
  const ws = XLSXStyle.utils.json_to_sheet(safeRows)
  const ref = ws['!ref']
  if (!ref) return ws

  const headerBg = options.headerBg ?? TEMPLATE_HEADER_BG
  const headerBorder = options.headerBorder ?? TEMPLATE_HEADER_BORDER
  const zebraRows = options.zebraRows ?? false

  const range = XLSXStyle.utils.decode_range(ref)
  const colWidths: number[] = []

  for (let c = range.s.c; c <= range.e.c; c++) {
    let maxLen = 12
    for (let r = range.s.r; r <= range.e.r; r++) {
      const addr = XLSXStyle.utils.encode_cell({ r, c })
      const cell = ws[addr]
      if (!cell) continue

      const text = String(cell.v ?? '')
      maxLen = Math.max(maxLen, ...text.split('\n').map((line) => line.length))

      if (r === range.s.r) {
        // Highlighted full header row so column names are immediately recognizable
        cell.s = {
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { patternType: 'solid', fgColor: { rgb: headerBg } },
          alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
          border: {
            top: { style: 'thin', color: { rgb: headerBorder } },
            bottom: { style: 'medium', color: { rgb: headerBorder } },
            left: { style: 'thin', color: { rgb: headerBorder } },
            right: { style: 'thin', color: { rgb: headerBorder } },
          },
        }
      } else {
        const isEvenDataRow = zebraRows && (r - range.s.r) % 2 === 0
        cell.s = {
          font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' } },
          fill: isEvenDataRow
            ? { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } }
            : undefined,
          alignment: { horizontal: 'left', vertical: 'center', wrapText: false },
          border: {
            top: { style: 'thin', color: { rgb: DATA_CELL_BORDER } },
            bottom: { style: 'thin', color: { rgb: DATA_CELL_BORDER } },
            left: { style: 'thin', color: { rgb: DATA_CELL_BORDER } },
            right: { style: 'thin', color: { rgb: DATA_CELL_BORDER } },
          },
        }
      }
    }
    colWidths.push(Math.min(44, Math.max(14, maxLen + 5)))
  }

  ws['!cols'] = colWidths.map((wch) => ({ wch }))
  ws['!rows'] = Array.from({ length: range.e.r - range.s.r + 1 }, (_, i) => ({
    hpt: i === 0 ? 24 : 20,
  }))
  return ws
}

/**
 * Exports any array of flat objects to a real .xlsx Excel workbook.
 */
export function exportToExcel<T extends object>(rows: T[], filename: string, sheetName = 'Report') {
  const safeRows = sanitizeSpreadsheetRows(rows)
  const worksheet = XLSX.utils.json_to_sheet(safeRows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31))
  const cleanName = sanitizeFilename(filename, 'export')
  const safeName = cleanName.endsWith('.xlsx') ? cleanName : `${cleanName}.xlsx`
  XLSX.writeFile(workbook, safeName)
}

/**
 * Downloads a multi-sheet .xlsx import template with styled Template + Instructions sheets.
 */
export function downloadMultiSheetExcelTemplate(
  sampleRows: Array<Record<string, string | number>>,
  instructionRows: Array<{ Column: string; Required: string; Format: string; Example: string; Notes: string }>,
  filename: string,
  sheetName = 'Template'
) {
  const wb = XLSXStyle.utils.book_new()
  const templateSheet = createStyledHeaderWorksheet(sampleRows, {
    headerBg: TEMPLATE_HEADER_BG,
    headerBorder: TEMPLATE_HEADER_BORDER,
  })
  const instructionsSheet = createStyledHeaderWorksheet(instructionRows, {
    headerBg: INSTRUCTIONS_HEADER_BG,
    headerBorder: INSTRUCTIONS_HEADER_BORDER,
    zebraRows: true,
  })
  XLSXStyle.utils.book_append_sheet(wb, templateSheet, sheetName.slice(0, 31))
  XLSXStyle.utils.book_append_sheet(wb, instructionsSheet, 'Instructions')
  const cleanName = sanitizeFilename(filename, 'template')
  const safeName = cleanName.endsWith('.xlsx') ? cleanName : `${cleanName}.xlsx`
  XLSXStyle.writeFile(wb, safeName)
}

const VALIDATION_META_SHEET = '__ValidationMeta'

export function downloadValidationReportExcel(
  rows: ImportFeedRowSnapshot[],
  importType: ImportType,
  filename: string
) {
  const reportRows = rows.map((r) => ({
    __ROW_NO: r.rowNumber,
    __VALIDATION_STATUS: r.status.toUpperCase(),
    __REASON: r.reason || 'OK — Validated',
    ...r.raw,
  }))
  const metaRows = [
    {
      signature: 'FDS-ERP-VALIDATED-V1',
      importType,
      validatedAt: new Date().toISOString(),
      totalRows: rows.length,
      validRows: rows.filter((r) => r.status === 'valid').length,
      failedRows: rows.filter((r) => r.status !== 'valid').length,
    },
  ]
  const wb = XLSXStyle.utils.book_new()
  const reportSheet = createStyledHeaderWorksheet(reportRows, {
    headerBg: TEMPLATE_HEADER_BG,
    headerBorder: TEMPLATE_HEADER_BORDER,
    zebraRows: true,
  })
  XLSXStyle.utils.book_append_sheet(wb, reportSheet, 'ValidationReport')
  XLSXStyle.utils.book_append_sheet(wb, XLSXStyle.utils.json_to_sheet(metaRows), VALIDATION_META_SHEET)
  const cleanName = sanitizeFilename(filename, 'validation-report')
  const safeName = cleanName.endsWith('.xlsx') ? cleanName : `${cleanName}.xlsx`
  XLSXStyle.writeFile(wb, safeName)
}

export async function parseValidationReportFile(
  file: File,
  expectedImportType: ImportType
): Promise<{
  ok: boolean
  reason?: string
  rawRows: Record<string, unknown>[]
}> {
  const validation = await validateSpreadsheetUpload(file)
  if (!validation.ok) {
    return { ok: false, reason: validation.error || 'Invalid uploaded file.', rawRows: [] }
  }
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const metaSheet = workbook.Sheets[VALIDATION_META_SHEET]
  if (!metaSheet) {
    return {
      ok: false,
      reason: 'Missing validation metadata. Only validated report files downloaded from Step 2 are accepted in Step 3.',
      rawRows: [],
    }
  }
  const meta = XLSX.utils.sheet_to_json<Record<string, unknown>>(metaSheet)
  if (meta.length === 0 || meta[0].signature !== 'FDS-ERP-VALIDATED-V1') {
    return {
      ok: false,
      reason: 'Invalid validation report signature. Please generate and download a fresh report in Step 2.',
      rawRows: [],
    }
  }
  if (String(meta[0].importType || '') !== expectedImportType) {
    return {
      ok: false,
      reason: `This validation report belongs to "${String(meta[0].importType || 'another module')}", not "${expectedImportType}".`,
      rawRows: [],
    }
  }
  const dataSheet = workbook.Sheets[workbook.SheetNames[0]]
  if (!dataSheet) {
    return { ok: false, reason: 'Validation report has no data sheet.', rawRows: [] }
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(dataSheet, { defval: '' })
  const cleanedRows = rows.map((row) => {
    const copy: Record<string, unknown> = {}
    Object.keys(row).forEach((k) => {
      if (!k.startsWith('__')) copy[k] = row[k]
    })
    return copy
  })
  return { ok: true, rawRows: cleanedRows }
}

/**
 * Exports a customer ledger statement to Excel with company, customer, period, opening/closing summary.
 */
export function exportCustomerLedgerExcel(params: {
  company: CompanySettings
  customer: Customer
  fromDate: string
  toDate: string
  openingBalance: number
  totalDebit: number
  totalCredit: number
  closingBalance: number
  rows: CustomerLedgerRow[]
}) {
  const { company, customer, fromDate, toDate, openingBalance, totalDebit, totalCredit, closingBalance, rows } = params
  const summaryRows = [
    { Field: 'Company', Value: company.companyName },
    { Field: 'Company GSTIN', Value: company.gstin },
    { Field: 'Customer Name', Value: `${customer.name} (${customer.code})` },
    { Field: 'Customer GSTIN', Value: customer.gstin || 'Unregistered' },
    { Field: 'Address', Value: `${customer.billingAddress}, ${customer.city}, ${customer.state}` },
    { Field: 'Statement Period', Value: `${fromDate || 'Start'} to ${toDate || 'Current'}` },
    { Field: 'Opening Balance (INR)', Value: openingBalance.toFixed(2) },
    { Field: 'Total Debit (INR)', Value: totalDebit.toFixed(2) },
    { Field: 'Total Credit (INR)', Value: totalCredit.toFixed(2) },
    { Field: 'Closing Balance (INR)', Value: closingBalance.toFixed(2) },
  ]
  const txRows = rows.map((r) => ({
    Date: r.date,
    'Transaction Type': r.transactionType,
    'Reference Number': r.referenceNumber,
    Description: r.description,
    'Debit (INR)': Number(r.debit.toFixed(2)),
    'Credit (INR)': Number(r.credit.toFixed(2)),
    'Running Balance (INR)': Number(r.runningBalance.toFixed(2)),
  }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'StatementSummary')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(txRows), 'LedgerStatement')
  XLSX.writeFile(wb, `ledger-${customer.code}-${fromDate || 'all'}-to-${toDate || 'all'}.xlsx`)
}

/**
 * Generates an A4 PDF Customer Ledger Statement using jsPDF.
 */
export function exportCustomerLedgerPDF(params: {
  company: CompanySettings
  customer: Customer
  fromDate: string
  toDate: string
  openingBalance: number
  totalDebit: number
  totalCredit: number
  closingBalance: number
  rows: CustomerLedgerRow[]
}) {
  const { company, customer, fromDate, toDate, openingBalance, totalDebit, totalCredit, closingBalance, rows } = params
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  // Official FDS brand header (white logo card + Primary Blue banner)
  doc.setFillColor(23, 111, 165) // #176FA5
  doc.rect(0, 0, pageWidth, 27, 'F')
  doc.setFillColor(128, 195, 74) // #80C34A subtle accent stripe
  doc.rect(0, 27, pageWidth, 1.5, 'F')
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(14, 4.5, 22, 18, 1.5, 1.5, 'F')
  const ledgerLogoH = 15
  const ledgerLogoW = ledgerLogoH * FDS_LOGO_ASPECT_RATIO
  doc.addImage(
    FDS_LOGO_PDF_DATA_URL,
    'PNG',
    14 + (22 - ledgerLogoW) / 2,
    4.5 + (18 - ledgerLogoH) / 2,
    ledgerLogoW,
    ledgerLogoH,
    'fds-logo',
    'FAST'
  )
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13.5)
  doc.text(company.companyName, 40, 11.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.8)
  doc.text(`${company.address}, ${company.city}, ${company.state} | GSTIN: ${company.gstin}`, 40, 17)
  doc.text(`Ph: ${company.phone} | ${company.email}`, 40, 21.8)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('CUSTOMER LEDGER STATEMENT', pageWidth - 14, 13, { align: 'right' })

  doc.setTextColor(38, 55, 70) // #263746
  doc.setFontSize(9)
  doc.text(`Customer: ${customer.name} (${customer.code})`, 14, 34)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`GSTIN: ${customer.gstin || 'Unregistered'} | Contact: ${customer.contactPerson} (${customer.phone})`, 14, 39)
  doc.text(`Address: ${customer.billingAddress}`, 14, 44)
  doc.text(`Period: ${fromDate ? formatDate(fromDate) : 'Beginning'} to ${toDate ? formatDate(toDate) : 'Present'}`, 14, 49)

  doc.setFont('helvetica', 'bold')
  doc.text(`Opening: INR ${openingBalance.toFixed(2)}`, pageWidth - 14, 34, { align: 'right' })
  doc.text(`Total Dr: INR ${totalDebit.toFixed(2)}`, pageWidth - 14, 39, { align: 'right' })
  doc.text(`Total Cr: INR ${totalCredit.toFixed(2)}`, pageWidth - 14, 44, { align: 'right' })
  doc.text(`Closing: INR ${closingBalance.toFixed(2)}`, pageWidth - 14, 49, { align: 'right' })

  autoTable(doc, {
    startY: 55,
    head: [['Date', 'Type', 'Ref #', 'Description', 'Debit', 'Credit', 'Balance']],
    body: rows.map((r) => [
      formatDate(r.date),
      r.transactionType,
      r.referenceNumber,
      r.description,
      r.debit > 0 ? r.debit.toFixed(2) : '-',
      r.credit > 0 ? r.credit.toFixed(2) : '-',
      r.runningBalance.toFixed(2),
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [23, 111, 165], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 248, 250] },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  })

  doc.save(`customer-ledger-${customer.code}.pdf`)
}

export function downloadExcelTemplate(
  sampleRows: Array<Record<string, string | number | unknown>>,
  filename: string,
  sheetName = 'ImportTemplate'
) {
  const wb = XLSXStyle.utils.book_new()
  const ws = createStyledHeaderWorksheet(sampleRows, {
    headerBg: TEMPLATE_HEADER_BG,
    headerBorder: TEMPLATE_HEADER_BORDER,
  })
  XLSXStyle.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31))
  const cleanName = sanitizeFilename(filename, 'import-template')
  const safeName = cleanName.endsWith('.xlsx') ? cleanName : `${cleanName}.xlsx`
  XLSXStyle.writeFile(wb, safeName)
}

/**
 * Exports rows to a RFC-4180 CSV string and optionally triggers browser download.
 */
export function rowsToCSV<T extends object>(rows: T[]): string {
  if (rows.length === 0) return ''
  const headers = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [
    headers.map(esc).join(','),
    ...rows.map((r) => headers.map((h) => esc((r as Record<string, unknown>)[h])).join(',')),
  ]
  return lines.join('\n')
}

export function exportToCSV<T extends object>(rows: T[], filename: string): string {
  const csv = rowsToCSV(rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
  return csv
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Parses an uploaded Excel/CSV file into JSON rows.
 */
export async function parseExcelFile(file: File): Promise<Record<string, unknown>[]> {
  const validation = await validateSpreadsheetUpload(file)
  if (!validation.ok) {
    throw new Error(validation.error || 'Invalid spreadsheet file.')
  }
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const firstSheet = workbook.SheetNames[0]
  if (!firstSheet) return []
  return XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' })
}

function fmtIN(val: number): string {
  return Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function renderInvoicePageToDoc(
  doc: jsPDF,
  invoice: SalesInvoice,
  customer: Customer | undefined,
  company: CompanySettings
) {
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const m = 12
  const contentW = pageWidth - m * 2
  const NAVY: [number, number, number] = [23, 111, 165]       // #176FA5 Primary Blue
  const SLATE_900: [number, number, number] = [38, 55, 70]    // #263746 Primary Text
  const SLATE_700: [number, number, number] = [58, 75, 92]    // #3A4B5C
  const SLATE_600: [number, number, number] = [82, 98, 115]   // #526273
  const SLATE_500: [number, number, number] = [113, 128, 150] // #718096 Secondary Text
  const SLATE_300: [number, number, number] = [208, 219, 227] // #D0DBE3
  const SLATE_200: [number, number, number] = [229, 235, 240] // #E5EBF0 Border
  const SLATE_100: [number, number, number] = [237, 242, 246] // #EDF2F6
  const SLATE_50: [number, number, number] = [245, 248, 250]  // #F5F8FA Light Background
  const AMBER_700: [number, number, number] = [180, 83, 9]    // #B45309
  const EMERALD_700: [number, number, number] = [62, 110, 26] // #3E6E1A Secondary Green Dark
  const RED_600: [number, number, number] = [220, 38, 38]     // #DC2626

  const isInterState = invoice.igstTotal > 0
  const taxTotal = invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal
  const outstanding = Math.max(0, Number((invoice.grandTotal - invoice.paidAmount).toFixed(2)))
  const totalQty = invoice.items.reduce((sum, it) => sum + Number(it.qty || 0), 0)

  // 1. Clean White Header: Official FDS Logo + Company Info | GST TAX INVOICE Pill + Meta
  const logoH = 16.5
  const logoW = logoH * FDS_LOGO_ASPECT_RATIO
  doc.addImage(FDS_LOGO_PDF_DATA_URL, 'PNG', m, 10, logoW, logoH, 'fds-logo', 'FAST')

  const txLeft = m + logoW + 4
  doc.setTextColor(...NAVY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.text((company.companyName || '').toUpperCase(), txLeft, 14.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.4)
  doc.setTextColor(...SLATE_600)
  const compAddr = `${[company.address, company.city, company.state].filter(Boolean).join(', ')}${company.pincode ? ` - ${company.pincode}` : ''}`
  const compAddrLines = doc.splitTextToSize(compAddr, 118).slice(0, 3)
  doc.text(compAddrLines, txLeft, 18.5)
  let hy = 18.5 + compAddrLines.length * 3.3
  doc.text(
    `GSTIN: ${company.gstin || '-'}${company.drugLicenseNo ? `  |  DL No: ${company.drugLicenseNo}` : ''}`,
    txLeft,
    hy
  )
  hy += 3.5
  const contactParts = [
    company.phone ? `Ph: ${company.phone}` : '',
    company.email ? `Email: ${company.email}` : '',
  ].filter(Boolean)
  if (contactParts.length > 0) {
    doc.text(contactParts.join('  |  '), txLeft, hy)
    hy += 3.2
  }

  // Right side: dark pill + subtitle + meta
  const pillW = 36
  const pillH = 5.6
  const pillX = pageWidth - m - pillW
  doc.setFillColor(...NAVY)
  doc.roundedRect(pillX, 11, pillW, pillH, 1, 1, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.4)
  doc.text('GST TAX INVOICE', pillX + pillW / 2, 14.8, { align: 'center' })

  doc.setTextColor(...AMBER_700)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(5.8)
  doc.text('A4 PRINT FORMAT', pageWidth - m, 19.3, { align: 'right' })

  doc.setFontSize(7.2)
  const drawRightKV = (yPos: number, label: string, val: string, boldVal: boolean, valColor = SLATE_900) => {
    doc.setFont('helvetica', boldVal ? 'bold' : 'normal')
    doc.setTextColor(...valColor)
    doc.text(val, pageWidth - m, yPos, { align: 'right' })
    const valW = doc.getTextWidth(val)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...SLATE_500)
    doc.text(label, pageWidth - m - valW - 1, yPos, { align: 'right' })
  }
  drawRightKV(22.8, 'Invoice No:', invoice.invoiceNumber, true, NAVY)
  drawRightKV(26.1, 'Date:', formatDate(invoice.invoiceDate), true, SLATE_900)
  drawRightKV(29.4, 'Due Date:', formatDate(invoice.dueDate), false, SLATE_700)

  // Thick navy divider under header (adjusts cleanly for multi-line addresses)
  const headerBottomY = Math.max(32, hy + 1)
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(0.6)
  doc.line(m, headerBottomY, pageWidth - m, headerBottomY)
  doc.setLineWidth(0.25)

  // 2. Billing & Supply Info Rounded Card
  const infoY = headerBottomY + 3.5
  const infoH = 26
  doc.setDrawColor(...SLATE_300)
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(m, infoY, contentW, infoH, 1.2, 1.2, 'FD')
  const infoMidX = m + contentW * 0.5
  doc.setDrawColor(...SLATE_200)
  doc.line(infoMidX, infoY + 2.5, infoMidX, infoY + infoH - 2.5)

  // Left: BILL TO / SHIP TO
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.2)
  doc.setTextColor(...SLATE_500)
  doc.text('BILL TO / SHIP TO', m + 3, infoY + 4.8)

  doc.setFontSize(8.2)
  doc.setTextColor(...SLATE_900)
  doc.text(customer?.name || 'Walk-in Customer', m + 3, infoY + 9.2, { maxWidth: contentW * 0.5 - 6 })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.1)
  doc.setTextColor(...SLATE_600)
  const billAddr = doc.splitTextToSize(
    [customer?.billingAddress, customer?.city].filter(Boolean).join(', ') || '-',
    contentW * 0.5 - 6
  ).slice(0, 2)
  doc.text(billAddr, m + 3, infoY + 13)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...SLATE_700)
  doc.text('GSTIN: ', m + 3, infoY + 19.6)
  const gstLabelW = doc.getTextWidth('GSTIN: ')
  doc.setFont('helvetica', 'normal')
  doc.text(customer?.gstin || 'Unregistered / Retail', m + 3 + gstLabelW, infoY + 19.6)

  doc.setTextColor(...SLATE_600)
  doc.text(
    `Contact: ${customer?.contactPerson || '-'}${customer?.phone ? ` (${customer.phone})` : ''}`,
    m + 3,
    infoY + 23.2,
    { maxWidth: contentW * 0.5 - 6 }
  )

  // Right: INVOICE & SUPPLY DETAILS
  const rX = infoMidX + 3.5
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.2)
  doc.setTextColor(...SLATE_500)
  doc.text('INVOICE & SUPPLY DETAILS', rX, infoY + 4.8)

  const infoRows: Array<[string, string, boolean?]> = [
    ['Place of Supply:', `${invoice.placeOfSupply} (Code: ${invoice.placeOfSupplyCode})`, true],
    ['Payment Terms:', invoice.paymentTerms || '-'],
    ['Order Reference:', invoice.orderReference || 'Direct Invoice'],
    ['Dispatch Ref:', invoice.dispatchReference || '-'],
    ['Salesperson:', invoice.salesperson || '-'],
  ]
  doc.setFontSize(7.1)
  infoRows.forEach(([k, v, bold], idx) => {
    const ry = infoY + 9.2 + idx * 3.5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...SLATE_500)
    doc.text(k, rX, ry)
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setTextColor(...SLATE_900)
    doc.text(v, pageWidth - m - 3, ry, { align: 'right' })
  })

  // 3. Items Table with SKU/Batch second line, (rate%) subtitle, and Total footer row
  const tableStartY = infoY + infoH + 3.5
  const descColIdx = 1
  const cgstColIdx = 7
  const sgstColIdx = 8
  const headRow = isInterState
    ? ['#', 'Product Description & SKU', 'HSN', 'Qty', 'Rate', 'Disc%', 'Taxable', 'IGST', 'Total']
    : ['#', 'Product Description & SKU', 'HSN', 'Qty', 'Rate', 'Disc%', 'Taxable', 'CGST', 'SGST', 'Total']

  const bodyRows = invoice.items.map((it, idx) => {
    const skuLine = `SKU: ${it.sku}${it.batchNumber ? ` • Batch: ${it.batchNumber}` : ''}`
    const base = [
      String(idx + 1),
      `${it.productName}\n${skuLine}`,
      it.hsnCode || '-',
      `${it.qty} ${it.uom}`,
      it.rate.toFixed(2),
      `${it.discountPercent}%`,
      it.taxableAmount.toFixed(2),
    ]
    if (isInterState) {
      return [...base, `${it.igstAmount.toFixed(2)}\n(${it.gstRate}%)`, it.totalAmount.toFixed(2)]
    }
    return [
      ...base,
      `${it.cgstAmount.toFixed(2)}\n(${it.gstRate / 2}%)`,
      `${it.sgstAmount.toFixed(2)}\n(${it.gstRate / 2}%)`,
      it.totalAmount.toFixed(2),
    ]
  })

  const footRow = isInterState
    ? [
        { content: `Total (${invoice.items.length} Line Items)`, colSpan: 3, styles: { halign: 'center' as const } },
        String(totalQty),
        '',
        '',
        invoice.taxableAmount.toFixed(2),
        invoice.igstTotal.toFixed(2),
        fmtIN(invoice.grandTotal),
      ]
    : [
        { content: `Total (${invoice.items.length} Line Items)`, colSpan: 3, styles: { halign: 'center' as const } },
        String(totalQty),
        '',
        '',
        invoice.taxableAmount.toFixed(2),
        invoice.cgstTotal.toFixed(2),
        invoice.sgstTotal.toFixed(2),
        fmtIN(invoice.grandTotal),
      ]

  autoTable(doc, {
    startY: tableStartY,
    head: [headRow],
    body: bodyRows,
    foot: [footRow],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: { top: 2, right: 1.8, bottom: 2, left: 1.8 },
      lineColor: SLATE_200,
      lineWidth: 0.2,
      textColor: SLATE_900,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.9,
      lineColor: SLATE_300,
      halign: 'right',
    },
    footStyles: {
      fillColor: SLATE_100,
      textColor: SLATE_900,
      fontStyle: 'bold',
      fontSize: 7,
      lineColor: SLATE_300,
      halign: 'right',
    },
    alternateRowStyles: { fillColor: SLATE_50 },
    columnStyles: isInterState
      ? {
          0: { halign: 'center', cellWidth: 7 },
          1: { halign: 'left' },
          2: { halign: 'center', cellWidth: 16, fontSize: 6.5 },
          3: { halign: 'right', cellWidth: 14 },
          4: { halign: 'right', cellWidth: 17 },
          5: { halign: 'right', cellWidth: 11 },
          6: { halign: 'right', cellWidth: 18 },
          7: { halign: 'right', cellWidth: 19 },
          8: { halign: 'right', cellWidth: 20, fontStyle: 'bold' },
        }
      : {
          0: { halign: 'center', cellWidth: 7 },
          1: { halign: 'left' },
          2: { halign: 'center', cellWidth: 15, fontSize: 6.4 },
          3: { halign: 'right', cellWidth: 13 },
          4: { halign: 'right', cellWidth: 16 },
          5: { halign: 'right', cellWidth: 10 },
          6: { halign: 'right', cellWidth: 17 },
          7: { halign: 'right', cellWidth: 15.5 },
          8: { halign: 'right', cellWidth: 15.5 },
          9: { halign: 'right', cellWidth: 19, fontStyle: 'bold' },
        },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 0 || data.column.index === 2) data.cell.styles.halign = 'center'
        if (data.column.index === 1) data.cell.styles.halign = 'left'
      }
    },
    willDrawCell: (data) => {
      // Custom crisp two-line rendering for Product Description + SKU/Batch, and tax amount + (rate%)
      if (data.section === 'body' && data.column.index === descColIdx) {
        data.cell.text = []
      }
      if (
        data.section === 'body' &&
        (data.column.index === cgstColIdx || (!isInterState && data.column.index === sgstColIdx))
      ) {
        data.cell.text = []
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return
      const it = invoice.items[data.row.index]
      if (!it) return
      if (data.column.index === descColIdx) {
        const cx = data.cell.x + 1.8
        const maxW = data.cell.width - 3.6
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(6.8)
        doc.setTextColor(...SLATE_900)
        const nameLines = doc.splitTextToSize(it.productName, maxW)
        const startTextY = data.cell.y + 3.2
        doc.text(nameLines, cx, startTextY)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(5.6)
        doc.setTextColor(...SLATE_500)
        const skuLine = `SKU: ${it.sku}${it.batchNumber ? ` • Batch: ${it.batchNumber}` : ''}`
        doc.text(skuLine, cx, startTextY + nameLines.length * 2.8 + 0.2, { maxWidth: maxW })
      } else if (data.column.index === cgstColIdx) {
        const amt = isInterState ? it.igstAmount : it.cgstAmount
        const rate = isInterState ? it.gstRate : it.gstRate / 2
        const rx = data.cell.x + data.cell.width - 1.8
        const cy = data.cell.y + data.cell.height / 2
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(6.7)
        doc.setTextColor(...SLATE_900)
        doc.text(amt.toFixed(2), rx, cy - 0.5, { align: 'right' })
        doc.setFontSize(5.4)
        doc.setTextColor(...SLATE_500)
        doc.text(`(${rate}%)`, rx, cy + 2.1, { align: 'right' })
      } else if (!isInterState && data.column.index === sgstColIdx) {
        const rx = data.cell.x + data.cell.width - 1.8
        const cy = data.cell.y + data.cell.height / 2
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(6.7)
        doc.setTextColor(...SLATE_900)
        doc.text(it.sgstAmount.toFixed(2), rx, cy - 0.5, { align: 'right' })
        doc.setFontSize(5.4)
        doc.setTextColor(...SLATE_500)
        doc.text(`(${it.gstRate / 2}%)`, rx, cy + 2.1, { align: 'right' })
      }
    },
    margin: { left: m, right: m },
  })

  // 4. Footer Totals Cards & Bank Details
  let curY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4
  if (curY + 62 > pageHeight - 10) {
    doc.addPage()
    curY = 14
  }

  const leftW = contentW * 0.57
  const gap = 3.5
  const rightX = m + leftW + gap
  const rightW = contentW - leftW - gap

  // Left Top Card: Amount Chargeable (In Words)
  doc.setDrawColor(...SLATE_300)
  doc.setFillColor(...SLATE_50)
  doc.roundedRect(m, curY, leftW, 13.5, 1.2, 1.2, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6)
  doc.setTextColor(...SLATE_500)
  doc.text('AMOUNT CHARGEABLE (IN WORDS)', m + 3, curY + 4.3)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.6)
  doc.setTextColor(...SLATE_900)
  const words = doc.splitTextToSize(numberToWordsINR(invoice.grandTotal).replace(/^INR\s+/i, 'Rupees '), leftW - 6)
  doc.text(words, m + 3, curY + 8.6)

  // Left Bottom Card: Company Bank Details
  const bankY = curY + 16.5
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...SLATE_300)
  doc.roundedRect(m, bankY, leftW, 18.5, 1.2, 1.2, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  doc.setTextColor(...SLATE_900)
  doc.text('Company Bank Details', m + 3, bankY + 5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.8)
  doc.setTextColor(...SLATE_600)
  doc.text(`Bank: `, m + 3, bankY + 10)
  doc.setFont('helvetica', 'bold')
  doc.text(company.bankName || '-', m + 3 + doc.getTextWidth('Bank: '), bankY + 10, { maxWidth: leftW / 2 - 12 })

  doc.setFont('helvetica', 'normal')
  doc.text(`IFSC: `, m + 3, bankY + 14.2)
  doc.setFont('helvetica', 'bold')
  doc.text(company.ifscCode || '-', m + 3 + doc.getTextWidth('IFSC: '), bankY + 14.2)

  const bankCol2X = m + leftW * 0.52
  doc.setFont('helvetica', 'normal')
  doc.text(`A/C No: `, bankCol2X, bankY + 10)
  doc.setFont('helvetica', 'bold')
  doc.text(company.bankAccountNo || '-', bankCol2X + doc.getTextWidth('A/C No: '), bankY + 10)

  doc.setFont('helvetica', 'normal')
  doc.text(`Branch: ${company.bankBranch || '-'}`, bankCol2X, bankY + 14.2, { maxWidth: leftW * 0.46 })

  // Right Card: Totals Summary
  const summaryLines: Array<{ label: string; val: string; color?: [number, number, number]; sep?: boolean }> = [
    { label: 'Subtotal', val: `Rs. ${fmtIN(invoice.subtotal)}` },
    { label: 'Total Discount', val: `- Rs. ${fmtIN(invoice.totalDiscount)}`, color: EMERALD_700 },
    { label: 'Taxable Amount', val: `Rs. ${fmtIN(invoice.taxableAmount)}`, sep: true },
  ]
  if (taxTotal > 0) {
    if (isInterState) {
      summaryLines.push({ label: 'IGST', val: `Rs. ${fmtIN(invoice.igstTotal)}` })
    } else {
      summaryLines.push({ label: 'CGST', val: `Rs. ${fmtIN(invoice.cgstTotal)}` })
      summaryLines.push({ label: 'SGST', val: `Rs. ${fmtIN(invoice.sgstTotal)}` })
    }
  } else {
    summaryLines.push({ label: 'GST', val: 'Not Applied (Rs. 0.00)', color: SLATE_500 })
  }
  summaryLines.push({ label: 'Round Off', val: `Rs. ${fmtIN(invoice.roundOff)}` })

  const rCardH = summaryLines.length * 4.5 + 15
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...SLATE_300)
  doc.roundedRect(rightX, curY, rightW, rCardH, 1.2, 1.2, 'FD')

  let sy = curY + 5
  doc.setFontSize(7.1)
  summaryLines.forEach((line) => {
    if (line.sep) {
      doc.setDrawColor(...SLATE_100)
      doc.line(rightX + 3, sy - 3.2, rightX + rightW - 3, sy - 3.2)
    }
    doc.setFont('helvetica', line.sep ? 'bold' : 'normal')
    doc.setTextColor(...(line.sep ? SLATE_900 : SLATE_600))
    doc.text(line.label, rightX + 3, sy)
    doc.setFont('helvetica', line.sep ? 'bold' : 'normal')
    doc.setTextColor(...(line.color || SLATE_900))
    doc.text(line.val, rightX + rightW - 3, sy, { align: 'right' })
    sy += 4.5
  })

  // Grand Total Divider + Row
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(0.55)
  doc.line(rightX + 3, sy - 2, rightX + rightW - 3, sy - 2)
  doc.setLineWidth(0.25)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  doc.setTextColor(...NAVY)
  doc.text('Grand Total', rightX + 3, sy + 2.6)
  doc.text(`Rs. ${fmtIN(invoice.grandTotal)}`, rightX + rightW - 3, sy + 2.6, { align: 'right' })

  doc.setFontSize(6.8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...SLATE_600)
  doc.text(`Paid: Rs. ${fmtIN(invoice.paidAmount)}`, rightX + 3, sy + 7.2)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...RED_600)
  doc.text(`Balance: Rs. ${fmtIN(outstanding)}`, rightX + rightW - 3, sy + 7.2, { align: 'right' })

  // 5. Terms & Authorized Signatory Footer
  const sigY = Math.min(Math.max(curY + Math.max(38, rCardH + 6), 255), pageHeight - 25)
  doc.setDrawColor(...SLATE_300)
  doc.line(m, sigY, pageWidth - m, sigY)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.6)
  doc.setTextColor(...SLATE_700)
  doc.text('TERMS & CONDITIONS', m, sigY + 4.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(...SLATE_600)
  doc.text(doc.splitTextToSize(company.defaultTerms || '', contentW * 0.62), m, sigY + 8.3)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.8)
  doc.setTextColor(...SLATE_900)
  doc.text(`For ${company.companyName}`, pageWidth - m, sigY + 4.5, { align: 'right' })

  doc.setDrawColor(...SLATE_300)
  doc.line(pageWidth - m - 52, sigY + 15.5, pageWidth - m, sigY + 15.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.6)
  doc.setTextColor(...SLATE_600)
  doc.text('Authorized Signatory', pageWidth - m, sigY + 19, { align: 'right' })
}

function formatSGArchShort(archType?: string): string {
  if (!archType) return ''
  const lower = archType.toLowerCase()
  if (lower.includes('mand')) return 'MAND'
  if (lower.includes('max')) return 'MAX'
  if (lower.includes('dual')) return 'DUAL ARCH'
  return archType.toUpperCase()
}

function fmtSGAmount(val: number): string {
  return Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function fmtSGWords(total: number): string {
  const raw = numberToWordsINR(total)
    .replace(/^INR\s+/i, '')
    .replace(/^Rupees\s+/i, '')
    .trim()
  return `Rupees : ${raw}`
}

/**
 * Classic bordered formal Times-serif GST Tax Invoice PDF strictly for Surgical Guide invoices.
 * Regular ERP invoices continue using renderInvoicePageToDoc untouched.
 */
function renderSurgicalGuideInvoicePageToDoc(
  doc: jsPDF,
  invoice: SalesInvoice,
  customer: Customer | undefined,
  company: CompanySettings,
  bankAccount?: BankAccount
) {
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

  const x0 = 10
  const totalW = 190
  const xEnd = x0 + totalW

  // Official Fredna Dental Systems brand palette
  const NAVY = [38, 55, 70] as const          // #263746 Primary Text
  const BLUE_DARK = [23, 111, 165] as const   // #176FA5 Primary Blue
  const BLUE_ACCENT = [128, 195, 74] as const // #80C34A Secondary Green (accent check)
  const BLUE_100 = [225, 238, 246] as const   // #E1EEF6 Light Blue Tint
  const BLUE_50 = [240, 246, 250] as const    // #F0F6FA Soft Blue Surface

  doc.setDrawColor(...BLUE_DARK)
  doc.setTextColor(...NAVY)
  doc.setLineWidth(0.5)

  // Outer border drawn around 272mm tall sheet frame
  const yTop = 10
  const yBottom = 282
  doc.setDrawColor(...BLUE_DARK)
  doc.rect(x0, yTop, totalW, yBottom - yTop)
  doc.setDrawColor(...BLUE_DARK)
  doc.setLineWidth(0.25)

  // 1. Header Band (3 columns: Official FDS Logo | Company | Copy Checkboxes)
  const hHeader = 30
  const yAfterHeader = yTop + hHeader
  const cBrandW = 42
  const cCopyW = 48
  const cCompX = x0 + cBrandW
  const cCompW = totalW - cBrandW - cCopyW
  const cCopyX = cCompX + cCompW

  doc.setFillColor(255, 255, 255)
  doc.rect(x0, yTop, cBrandW, hHeader, 'F')
  doc.line(x0, yAfterHeader, xEnd, yAfterHeader)
  doc.line(cCompX, yTop, cCompX, yAfterHeader)
  doc.line(cCopyX, yTop, cCopyX, yAfterHeader)

  // Left: Official FDS Logo PNG (preserving exact aspect ratio & original colors)
  const sgLogoH = 24
  const sgLogoW = sgLogoH * FDS_LOGO_ASPECT_RATIO
  doc.addImage(
    FDS_LOGO_PDF_DATA_URL,
    'PNG',
    x0 + (cBrandW - sgLogoW) / 2,
    yTop + (hHeader - sgLogoH) / 2,
    sgLogoW,
    sgLogoH,
    'fds-logo',
    'FAST'
  )

  // Middle: Company Details
  const compCenter = cCompX + cCompW / 2
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(11.5)
  doc.text((company.companyName || 'FREDNA DENTAL SYSTEMS').toUpperCase(), compCenter, yTop + 7.5, {
    align: 'center',
    maxWidth: cCompW - 4,
  })
  doc.setTextColor(51, 65, 85)
  doc.setFont('times', 'normal')
  doc.setFontSize(7.8)
  const addrStr = [company.address, company.city, company.pincode].filter(Boolean).join(', ')
  const addrLines = doc.splitTextToSize(addrStr || '-', cCompW - 6)
  doc.text(addrLines, compCenter, yTop + 12.5, { align: 'center' })
  let cy = yTop + 12.5 + addrLines.length * 3.5
  if (company.phone) {
    doc.text(`TEL : ${company.phone}`, compCenter, cy + 0.5, { align: 'center' })
    cy += 3.8
  }
  doc.setTextColor(...BLUE_DARK)
  doc.setFont('times', 'bold')
  doc.setFontSize(8.5)
  doc.text(`GST TIN NO : ${company.gstin || '-'}`, compCenter, Math.min(cy + 1.5, yAfterHeader - 2.5), {
    align: 'center',
  })

  // Right: Copy Checkboxes Table
  const boxX = cCopyX + 3
  const boxY = yTop + 6
  const boxW = cCopyW - 6
  const rowH = 6
  const chkColW = 7
  const copyLabels = ['Original for Recipient', 'Duplicate for Transporter', 'Triplicate for Supplier']
  doc.setFillColor(...BLUE_50)
  doc.rect(boxX, boxY, boxW, rowH, 'F')
  doc.setDrawColor(...BLUE_DARK)
  doc.rect(boxX, boxY, boxW, rowH * 3)
  doc.line(boxX + chkColW, boxY, boxX + chkColW, boxY + rowH * 3)
  const SLATE_700: readonly [number, number, number] = [51, 65, 85]
  copyLabels.forEach((lbl, idx) => {
    const ry = boxY + idx * rowH
    if (idx > 0) doc.line(boxX, ry, boxX + boxW, ry)
    doc.setFont('times', idx === 0 ? 'bold' : 'normal')
    const txtColor: readonly [number, number, number] = idx === 0 ? NAVY : SLATE_700
    doc.setTextColor(txtColor[0], txtColor[1], txtColor[2])
    doc.setFontSize(6.8)
    doc.text(lbl, boxX + chkColW + (boxW - chkColW) / 2, ry + 4, { align: 'center' })
  })
  // Vector checkmark inside first checkbox (accent blue)
  doc.setDrawColor(...BLUE_ACCENT)
  doc.setLineWidth(0.5)
  doc.line(boxX + 1.9, boxY + 3.1, boxX + 3.1, boxY + 4.4)
  doc.line(boxX + 3.1, boxY + 4.4, boxX + 5.3, boxY + 1.6)
  doc.setDrawColor(...BLUE_DARK)
  doc.setLineWidth(0.25)

  // 2. Primary Blue "Tax Invoice" Bar
  const yTaxBar = yAfterHeader
  doc.setFillColor(...BLUE_DARK)
  doc.setDrawColor(...BLUE_DARK)
  doc.rect(x0, yTaxBar, totalW, 7, 'FD')
  doc.setTextColor(255, 255, 255)
  doc.setFont('times', 'bold')
  doc.setFontSize(11)
  doc.text('Tax Invoice', x0 + totalW / 2, yTaxBar + 4.9, { align: 'center' })
  doc.setDrawColor(...BLUE_DARK)

  // 3. Invoice Metadata
  const yMeta = yTaxBar + 7
  const hMeta = 17
  doc.line(x0, yMeta + hMeta, xEnd, yMeta + hMeta)
  doc.setFontSize(9)
  const metaRows: Array<[string, string]> = [
    ['Invoice No', invoice.invoiceNumber],
    ['Invoice date', formatDate(invoice.invoiceDate)],
    ['State', invoice.placeOfSupply || company.state || '-'],
  ]
  metaRows.forEach(([k, v], i) => {
    const my = yMeta + 5 + i * 4.8
    doc.setTextColor(...BLUE_DARK)
    doc.setFont('times', 'bold')
    doc.text(k, x0 + 3, my)
    doc.text(':', x0 + 28, my)
    doc.setTextColor(...NAVY)
    doc.setFont('times', i === 0 ? 'bold' : 'normal')
    doc.text(v, x0 + 31, my)
  })

  // 4. Light Blue "Bill to Party" Bar
  const yBillBar = yMeta + hMeta
  doc.setFillColor(...BLUE_100)
  doc.rect(x0, yBillBar, totalW, 6.5, 'FD')
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(10.5)
  doc.text('Bill to Party', x0 + totalW / 2, yBillBar + 4.6, { align: 'center' })

  // 5. Bill to Party Details
  const yBill = yBillBar + 6.5
  const hBill = 25
  doc.line(x0, yBill + hBill, xEnd, yBill + hBill)
  doc.setFontSize(9)
  doc.setTextColor(...BLUE_DARK)
  doc.setFont('times', 'bold')
  doc.text('Name', x0 + 3, yBill + 5)
  doc.setTextColor(...NAVY)
  doc.text((customer?.name || 'Walk-in Customer').toUpperCase(), x0 + 28, yBill + 5, {
    maxWidth: totalW - 32,
  })
  doc.setTextColor(...BLUE_DARK)
  doc.text('Address', x0 + 3, yBill + 10)
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'normal')
  const billAddr = [customer?.billingAddress, customer?.city].filter(Boolean).join(', ') || '-'
  const billLines = doc.splitTextToSize(billAddr, totalW - 34).slice(0, 2)
  doc.text(billLines, x0 + 28, yBill + 10)
  doc.setTextColor(...BLUE_DARK)
  doc.setFont('times', 'bold')
  doc.text('GST No', x0 + 3, yBill + 18.5)
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'normal')
  doc.text(customer?.gstin || '-', x0 + 28, yBill + 18.5)
  if (customer?.stateCode) {
    doc.setTextColor(...BLUE_DARK)
    doc.setFont('times', 'bold')
    doc.text('State Code :', x0 + 96, yBill + 18.5)
    doc.setTextColor(...NAVY)
    doc.setFont('times', 'normal')
    doc.text(customer.stateCode, x0 + 116, yBill + 18.5)
  }
  doc.setTextColor(...BLUE_DARK)
  doc.setFont('times', 'bold')
  doc.text('State', x0 + 3, yBill + 23)
  doc.text(':', x0 + 28, yBill + 23)
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'normal')
  doc.text((customer?.state || invoice.placeOfSupply || '-').toUpperCase(), x0 + 31, yBill + 23)

  // 6. Line Items Table with tall vertical ruled columns
  const yTable = yBill + hBill
  const yTableHeadH = 12
  const yTableEnd = 198
  const cols = isInterState
    ? {
        sno: [x0, x0 + 12],
        desc: [x0 + 12, x0 + 92],
        hsn: [x0 + 92, x0 + 112],
        taxable: [x0 + 112, x0 + 136],
        igstRate: [x0 + 136, x0 + 148],
        igstAmt: [x0 + 148, x0 + 168],
        total: [x0 + 168, xEnd],
      }
    : {
        sno: [x0, x0 + 11],
        desc: [x0 + 11, x0 + 82],
        hsn: [x0 + 82, x0 + 100],
        taxable: [x0 + 100, x0 + 120],
        cgstRate: [x0 + 120, x0 + 130],
        cgstAmt: [x0 + 130, x0 + 145],
        sgstRate: [x0 + 145, x0 + 155],
        sgstAmt: [x0 + 155, x0 + 170],
        total: [x0 + 170, xEnd],
      }

  // Header theme blue fill
  doc.setFillColor(...BLUE_DARK)
  doc.rect(x0, yTable, totalW, yTableHeadH, 'FD')

  const colEdges = isInterState
    ? [x0 + 12, x0 + 92, x0 + 112, x0 + 136, x0 + 168]
    : [x0 + 11, x0 + 82, x0 + 100, x0 + 120, x0 + 145, x0 + 170]
  const ySubHead = yTable + 6

  // White inner header dividers
  doc.setDrawColor(191, 219, 254)
  colEdges.forEach((cxEdge) => doc.line(cxEdge, yTable, cxEdge, yTable + yTableHeadH))
  if (isInterState) {
    doc.line(x0 + 136, ySubHead, x0 + 168, ySubHead)
    doc.line(x0 + 148, ySubHead, x0 + 148, yTable + yTableHeadH)
  } else {
    doc.line(x0 + 120, ySubHead, x0 + 170, ySubHead)
    doc.line(x0 + 130, ySubHead, x0 + 130, yTable + yTableHeadH)
    doc.line(x0 + 155, ySubHead, x0 + 155, yTable + yTableHeadH)
  }

  // Theme blue vertical column rules down body
  doc.setDrawColor(...BLUE_DARK)
  colEdges.forEach((cxEdge) => doc.line(cxEdge, yTable + yTableHeadH, cxEdge, yTableEnd))
  if (isInterState) {
    doc.line(x0 + 148, yTable + yTableHeadH, x0 + 148, yTableEnd)
  } else {
    doc.line(x0 + 130, yTable + yTableHeadH, x0 + 130, yTableEnd)
    doc.line(x0 + 155, yTable + yTableHeadH, x0 + 155, yTableEnd)
  }
  doc.line(x0, yTableEnd, xEnd, yTableEnd)

  // Header text (crisp white on #176FA5)
  doc.setTextColor(255, 255, 255)
  doc.setFont('times', 'bold')
  doc.setFontSize(8.2)
  const mid = (pair: number[]) => (pair[0] + pair[1]) / 2
  doc.text('S. No.', mid(cols.sno), yTable + 7, { align: 'center' })
  doc.text('Product Description', mid(cols.desc), yTable + 7, { align: 'center' })
  doc.text('HSN code', mid(cols.hsn), yTable + 7, { align: 'center' })
  doc.text('Taxable\nValue', mid(cols.taxable), yTable + 5, { align: 'center' })
  doc.text('Total', mid(cols.total), yTable + 7, { align: 'center' })

  doc.setFontSize(7.5)
  if (isInterState) {
    doc.text('IGST', mid([x0 + 136, x0 + 168]), yTable + 4.2, { align: 'center' })
    doc.text('Rate', mid([x0 + 136, x0 + 148]), yTable + 9.8, { align: 'center' })
    doc.text('Amount', mid([x0 + 148, x0 + 168]), yTable + 9.8, { align: 'center' })
  } else {
    doc.text('CGST', mid([x0 + 120, x0 + 145]), yTable + 4.2, { align: 'center' })
    doc.text('SGST', mid([x0 + 145, x0 + 170]), yTable + 4.2, { align: 'center' })
    doc.text('Rate', mid([x0 + 120, x0 + 130]), yTable + 9.8, { align: 'center' })
    doc.text('Amount', mid([x0 + 130, x0 + 145]), yTable + 9.8, { align: 'center' })
    doc.text('Rate', mid([x0 + 145, x0 + 155]), yTable + 9.8, { align: 'center' })
    doc.text('Amount', mid([x0 + 155, x0 + 170]), yTable + 9.8, { align: 'center' })
  }

  // Item Row 1
  const yRow1 = yTable + yTableHeadH + 8
  const archShort = formatSGArchShort(sg?.archType)
  const patientLine =
    sg?.patientName && sg.patientName !== 'Clinical Case'
      ? `${sg.patientName.toUpperCase()}${archShort ? ` (${archShort})` : ''}`
      : sg?.doctorName
      ? `DR. ${sg.doctorName.toUpperCase()}${archShort ? ` (${archShort})` : ''}`
      : archShort
  const descTitle = (sg?.productDescription || sg?.caseType || 'DENTAL IMPLANT SURGICAL GUIDE').toUpperCase()

  doc.setTextColor(...NAVY)
  doc.setFont('times', 'normal')
  doc.setFontSize(8.8)
  doc.text('1', mid(cols.sno), yRow1, { align: 'center' })

  doc.setFont('times', 'bold')
  const descW = cols.desc[1] - cols.desc[0] - 4
  const descLines = doc.splitTextToSize(descTitle, descW)
  doc.text(descLines, mid(cols.desc), yRow1, { align: 'center' })
  if (patientLine) {
    doc.setTextColor(...BLUE_DARK)
    doc.text(patientLine, mid(cols.desc), yRow1 + descLines.length * 4 + 0.5, {
      align: 'center',
      maxWidth: descW,
    })
    doc.setTextColor(...NAVY)
  }
  doc.text(sg?.hsnCode || '999312', mid(cols.hsn), yRow1, { align: 'center' })
  doc.text(fmtSGAmount(baseAmt), cols.taxable[1] - 1.5, yRow1, { align: 'right' })

  doc.setFont('times', 'normal')
  if (isInterState) {
    doc.text(hasGst ? `${effGstRate}%` : '', mid([x0 + 136, x0 + 148]), yRow1, { align: 'center' })
    doc.text(hasGst ? fmtSGAmount(baseIgst) : '-', x0 + 168 - 1.5, yRow1, { align: 'right' })
  } else {
    doc.text(hasGst ? `${effGstRate / 2}%` : '', mid([x0 + 120, x0 + 130]), yRow1, { align: 'center' })
    doc.text(hasGst ? fmtSGAmount(baseCgst) : '-', x0 + 145 - 1.5, yRow1, { align: 'right' })
    doc.text(hasGst ? `${effGstRate / 2}%` : '', mid([x0 + 145, x0 + 155]), yRow1, { align: 'center' })
    doc.text(hasGst ? fmtSGAmount(baseSgst) : '-', x0 + 170 - 1.5, yRow1, { align: 'right' })
  }
  doc.setFont('times', 'bold')
  doc.text(fmtSGAmount(baseAmt + baseIgst + baseCgst + baseSgst), xEnd - 1.5, yRow1, { align: 'right' })

  // Courier Row (explicitly separated)
  if (courierAmt > 0) {
    const yRow2 = yRow1 + Math.max(20, descLines.length * 4 + 14)
    doc.setFont('times', 'bold')
    doc.text('COURIER CHARGES', mid(cols.desc), yRow2, { align: 'center' })
    doc.text(fmtSGAmount(courierAmt), cols.taxable[1] - 1.5, yRow2, { align: 'right' })
    doc.setFont('times', 'normal')
    if (isInterState) {
      if (hasGst) {
        doc.text(`${effGstRate}%`, mid([x0 + 136, x0 + 148]), yRow2, { align: 'center' })
        doc.text(fmtSGAmount(courierIgst), x0 + 168 - 1.5, yRow2, { align: 'right' })
      }
    } else if (hasGst) {
      doc.text(`${effGstRate / 2}%`, mid([x0 + 120, x0 + 130]), yRow2, { align: 'center' })
      doc.text(fmtSGAmount(courierCgst), x0 + 145 - 1.5, yRow2, { align: 'right' })
      doc.text(`${effGstRate / 2}%`, mid([x0 + 145, x0 + 155]), yRow2, { align: 'center' })
      doc.text(fmtSGAmount(courierSgst), x0 + 170 - 1.5, yRow2, { align: 'right' })
    }
    doc.setFont('times', 'bold')
    doc.text(fmtSGAmount(courierAmt + courierIgst + courierCgst + courierSgst), xEnd - 1.5, yRow2, {
      align: 'right',
    })
  }

  // 7. Totals Split Block (Amount in Words | Tax Summary)
  const yTotals = yTableEnd
  const summaryRows: Array<[string, string]> = isInterState
    ? [
        ['Total Amount before Tax', fmtSGAmount(invoice.taxableAmount)],
        ['Add: IGST', fmtSGAmount(invoice.igstTotal)],
        ['Total Tax Amount', fmtSGAmount(taxTotal)],
        ['Total Amount after Tax:', fmtSGAmount(invoice.grandTotal)],
      ]
    : [
        ['Total Amount before Tax', fmtSGAmount(invoice.taxableAmount)],
        ['Add: CGST', fmtSGAmount(invoice.cgstTotal)],
        ['Add: SGST', fmtSGAmount(invoice.sgstTotal)],
        ['Total Tax Amount', fmtSGAmount(taxTotal)],
        ['Total Amount after Tax:', fmtSGAmount(invoice.grandTotal)],
      ]
  const sumRowH = 6.2
  const hTotals = summaryRows.length * sumRowH
  const yTotalsEnd = yTotals + hTotals
  const xSplit = x0 + 112
  const xSumVal = xEnd - 22

  // Left: Total Invoice amount in words
  doc.setFillColor(...BLUE_100)
  doc.rect(x0, yTotals, xSplit - x0, sumRowH, 'FD')
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(8.5)
  doc.text('Total Invoice amount in words', x0 + (xSplit - x0) / 2, yTotals + 4.3, { align: 'center' })
  doc.setFontSize(9)
  const wordsWrapped = doc.splitTextToSize(fmtSGWords(invoice.grandTotal), xSplit - x0 - 6)
  doc.text(wordsWrapped, x0 + 3, yTotals + sumRowH + (hTotals - sumRowH) / 2 + 1)

  // Right: Summary table (last row shaded #E1EEF6)
  summaryRows.forEach(([label, val], idx) => {
    const ry = yTotals + idx * sumRowH
    const isLast = idx === summaryRows.length - 1
    if (isLast) {
      doc.setFillColor(...BLUE_100)
      doc.rect(xSplit, ry, xEnd - xSplit, sumRowH, 'FD')
    } else if (idx > 0) {
      doc.line(xSplit, ry, xEnd, ry)
    }
    doc.setFont('times', 'bold')
    doc.setFontSize(8.3)
    const rowLabelColor: readonly [number, number, number] = isLast ? NAVY : BLUE_DARK
    doc.setTextColor(rowLabelColor[0], rowLabelColor[1], rowLabelColor[2])
    doc.text(label, xSplit + 2, ry + 4.3)
    doc.setTextColor(...NAVY)
    doc.text(val, xEnd - 1.5, ry + 4.3, { align: 'right' })
  })
  doc.line(xSplit, yTotals, xSplit, yTotalsEnd)
  doc.line(xSumVal, yTotals, xSumVal, yTotalsEnd)
  doc.line(x0, yTotalsEnd, xEnd, yTotalsEnd)

  // 8. Footer 3-column block (Bank Details | Common Seal | Authorised signatory)
  const yFoot = yTotalsEnd
  const xBankEnd = x0 + 82
  const xSealEnd = x0 + 112
  const hFootBar = 6.5

  doc.line(xBankEnd, yFoot, xBankEnd, yBottom)
  doc.line(xSealEnd, yFoot, xSealEnd, yBottom)

  // Left: Bank Details
  doc.setFillColor(...BLUE_100)
  doc.rect(x0, yFoot, xBankEnd - x0, hFootBar, 'FD')
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(8.8)
  doc.text('Bank Details', x0 + (xBankEnd - x0) / 2, yFoot + 4.5, { align: 'center' })

  const displayBankName = bankAccount?.bankName || company.bankName || '-'
  const displayBankBranch = bankAccount?.branchName || company.bankBranch || '-'
  const displayBankAccount = bankAccount?.accountNumber || company.bankAccountNo || '-'
  const displayIfsc = bankAccount?.ifscCode || company.ifscCode || '-'

  doc.setTextColor(...NAVY)
  doc.setFontSize(8.8)
  const bankLines = [
    displayBankName.toUpperCase(),
    `BRANCH : ${displayBankBranch.toUpperCase()}`,
    `Bank A/C : ${displayBankAccount}`,
    `Bank IFSC : ${displayIfsc}`,
  ]
  bankLines.forEach((line, i) => {
    doc.text(line, x0 + 3, yFoot + hFootBar + 8 + i * 7, { maxWidth: xBankEnd - x0 - 6 })
  })

  // Middle: Common Seal
  doc.setFillColor(...BLUE_50)
  doc.rect(xBankEnd, yBottom - hFootBar, xSealEnd - xBankEnd, hFootBar, 'FD')
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(8.8)
  doc.text('Common Seal', (xBankEnd + xSealEnd) / 2, yBottom - 2, { align: 'center' })

  // Right: Certification + Company + Authorised signatory
  const xSigW = xEnd - xSealEnd
  const xSigMid = xSealEnd + xSigW / 2
  doc.setFillColor(...BLUE_50)
  doc.rect(xSealEnd, yFoot, xSigW, 9, 'FD')
  doc.setTextColor(51, 65, 85)
  doc.setFont('times', 'normal')
  doc.setFontSize(7.5)
  doc.text('Certified that the particulars given above are true and correct', xSigMid, yFoot + 5.5, {
    align: 'center',
    maxWidth: xSigW - 4,
  })
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(9.5)
  doc.text((company.companyName || 'FREDNA DENTAL SYSTEMS').toUpperCase(), xSigMid, yFoot + 17, {
    align: 'center',
    maxWidth: xSigW - 4,
  })

  doc.setFillColor(...BLUE_50)
  doc.rect(xSealEnd, yBottom - hFootBar, xSigW, hFootBar, 'FD')
  doc.setTextColor(...NAVY)
  doc.setFont('times', 'bold')
  doc.setFontSize(8.8)
  doc.text('Authorised signatory', xSigMid, yBottom - 2, { align: 'center' })

  // Re-stroke outer frame in crisp brand blue so inner fills don't dim border edges
  doc.setDrawColor(...BLUE_DARK)
  doc.setLineWidth(0.5)
  doc.rect(x0, yTop, totalW, yBottom - yTop)
}

/**
 * Generates and downloads a single A4 GST Tax Invoice PDF using jsPDF.
 */
export function downloadInvoicePDF(
  invoice: SalesInvoice,
  customer: Customer | undefined,
  company: CompanySettings,
  bankAccount?: BankAccount
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  if (invoice.surgicalGuideDetails && invoice.items.length === 0) {
    renderSurgicalGuideInvoicePageToDoc(doc, invoice, customer, company, bankAccount)
  } else {
    renderInvoicePageToDoc(doc, invoice, customer, company)
  }
  doc.save(`${invoice.invoiceNumber}.pdf`)
}

/**
 * Generates and downloads a multi-invoice A4 PDF bundle.
 */
export async function downloadBulkInvoicesPDF(
  invoices: SalesInvoice[],
  customerMap: Map<string, Customer>,
  company: CompanySettings,
  filename = 'fds-bulk-invoices.pdf',
  bankAccountMap?: Map<string, BankAccount>,
  defaultBankAccount?: BankAccount,
  onProgress?: (done: number, total: number) => void
) {
  if (invoices.length === 0) return
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
  let lastYield = performance.now()
  for (let idx = 0; idx < invoices.length; idx++) {
    const inv = invoices[idx]
    if (idx > 0) doc.addPage()
    if (inv.surgicalGuideDetails && inv.items.length === 0) {
      const bank = (inv.bankAccountId ? bankAccountMap?.get(inv.bankAccountId) : undefined) || defaultBankAccount
      renderSurgicalGuideInvoicePageToDoc(doc, inv, customerMap.get(inv.customerId), company, bank)
    } else {
      renderInvoicePageToDoc(doc, inv, customerMap.get(inv.customerId), company)
    }
    if (onProgress) {
      const now = performance.now()
      if (idx === invoices.length - 1 || now - lastYield >= 60) {
        onProgress(idx + 1, invoices.length)
        lastYield = now
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
  }
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}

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

  downloadTextFile(xml, 'fredna-tally-vouchers-demo.xml', 'application/xml;charset=utf-8')
}
