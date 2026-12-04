export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe)
}

export function formatINRCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0
  const abs = Math.abs(safe)
  const sign = safe < 0 ? '-' : ''
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}K`
  return formatINR(safe, false)
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-IN').format(Number.isFinite(num) ? num : 0)
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return '-'
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return isoDate
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(isoDate)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = new Date(fromISO)
  const b = new Date(toISO)
  a.setHours(0, 0, 0, 0)
  b.setHours(0, 0, 0, 0)
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24))
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n]
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return ''
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const parts: string[] = []
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`)
  if (rest > 0) parts.push(twoDigitsToWords(rest))
  return parts.join(' ')
}

export function numberToWordsINR(amount: number): string {
  const safe = Math.max(0, Math.round(amount * 100) / 100)
  const rupees = Math.floor(safe)
  const paise = Math.round((safe - rupees) * 100)

  if (rupees === 0 && paise === 0) return 'Rupees Zero Only'

  let rem = rupees
  const crore = Math.floor(rem / 10000000)
  rem %= 10000000
  const lakh = Math.floor(rem / 100000)
  rem %= 100000
  const thousand = Math.floor(rem / 1000)
  rem %= 1000

  const parts: string[] = []
  if (crore > 0) parts.push(`${twoDigitsToWords(crore)} Crore`)
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`)
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`)
  if (rem > 0) parts.push(threeDigitsToWords(rem))

  let result = `Rupees ${parts.join(' ')}`
  if (paise > 0) {
    result += ` and ${twoDigitsToWords(paise)} Paise`
  }
  return `${result} Only`
}
