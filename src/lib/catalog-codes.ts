import type { GSTRate, UnitOfMeasurement } from '@/types/erp'

const VALID_GST_RATES = new Set<number>([0, 5, 12, 18, 28])
const VALID_UOMS = new Set<string>(['PCS', 'BOX', 'SET', 'KIT', 'PACK', 'ML', 'GM', 'TUBE'])

const KNOWN_GROUP_CODES: Record<string, string> = {
  'AR SUBMERGED IMPLANT SYSTEMS': 'ARSUB',
  'AR NARROW O TYPE': 'ARNAR',
  'SANTA & BIOARK': 'SNBIO',
  'IR TISSUE LEVEL IMPLANT SYSTEM': 'IRTIS',
  'BR EXTERNAL HEX IMPLANT SYSTEM': 'BREXT',
  'MR ONE BODY IMPLANT SYSTEM': 'MRONE',
  'DIGITAL PARTS': 'DIGPT',
  "SOHN'S BONE BUILDER": 'SOHNB',
  'SURGICAL INSTRUMENTS': 'SURGI',
}

const STOP_WORDS = new Set(['AND', 'OF', 'THE', 'FOR', 'IN', 'TO', 'A', 'AN'])

/** Normalize text for case/space-insensitive matching. */
export function normalizeLabel(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
}

export function normalizeLookupKey(value: unknown): string {
  return normalizeLabel(value).toUpperCase()
}

/**
 * Split a group or subgroup label into clean uppercase alphanumeric tokens.
 * Replaces `||` with `II` so dental lab labels stay distinguishable.
 */
function tokenizeLabel(label: string): string[] {
  const cleaned = label
    .toUpperCase()
    .replace(/\|\|/g, ' II ')
    .replace(/['’]/g, '')
    .replace(/&/g, ' ')
    .replace(/[^A-Z0-9\s]/g, ' ')
  const raw = cleaned.split(/\s+/).filter(Boolean)
  const meaningful = raw.filter((w) => !STOP_WORDS.has(w))
  return meaningful.length > 0 ? meaningful : raw
}

function padTo5(str: string): string {
  const clean = str.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (clean.length >= 5) return clean.slice(0, 5)
  return clean.padEnd(5, 'X')
}

function buildCandidates5(label: string, contextCode = ''): string[] {
  const tokens = tokenizeLabel(label)
  const joined = tokens.join('')
  const consonants = joined.replace(/[AEIOU]/g, '')
  const ctx = contextCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const candidates: string[] = []
  const push = (s: string) => {
    const c = s.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (c.length === 5 && !candidates.includes(c)) candidates.push(c)
  }

  // 1. Word-based meaningful 5-char combinations
  if (tokens.length === 1) {
    const t = tokens[0]
    push(padTo5(t))
    if (t.length > 5) {
      push(t.slice(0, 3) + t.slice(-2))
      push(t.slice(0, 4) + t.slice(-1))
      push(padTo5(consonants))
    }
  } else if (tokens.length === 2) {
    const [a, b] = tokens
    push(a.slice(0, 3) + b.slice(0, 2))
    push(a.slice(0, 2) + b.slice(0, 3))
    push(a.slice(0, 4) + b.slice(0, 1))
    push(a.slice(0, 1) + b.slice(0, 4))
    push(a.slice(0, 2) + b.slice(0, 2) + b.slice(-1))
    push(a.slice(0, 3) + b.slice(-2))
  } else if (tokens.length === 3) {
    const [a, b, c] = tokens
    push(a.slice(0, 2) + b.slice(0, 2) + c.slice(0, 1))
    push(a.slice(0, 2) + b.slice(0, 1) + c.slice(0, 2))
    push(a.slice(0, 1) + b.slice(0, 2) + c.slice(0, 2))
    push(a.slice(0, 3) + b.slice(0, 1) + c.slice(0, 1))
    push(a.slice(0, 1) + b.slice(0, 1) + c.slice(0, 3))
    push(a.slice(0, 2) + b.slice(0, 2) + c.slice(-1))
  } else if (tokens.length === 4) {
    const [a, b, c, d] = tokens
    push(a[0] + b[0] + c[0] + d.slice(0, 2))
    push(a.slice(0, 2) + b[0] + c[0] + d[0])
    push(a[0] + b.slice(0, 2) + c[0] + d[0])
    push(a[0] + b[0] + c.slice(0, 2) + d[0])
    push(a[0] + b[0] + c[0] + d[0] + d.slice(-1))
  } else if (tokens.length >= 5) {
    push(tokens.slice(0, 5).map((t) => t[0]).join(''))
    push(tokens[0].slice(0, 2) + tokens[1][0] + tokens[2][0] + tokens[tokens.length - 1][0])
    push(tokens[0][0] + tokens[1][0] + tokens[2][0] + tokens[tokens.length - 2][0] + tokens[tokens.length - 1][0])
    push(tokens[0][0] + tokens[1][0] + tokens[tokens.length - 1].slice(0, 3))
  }

  // 2. Context-prefixed disambiguators (great when same subgroup exists across groups, e.g. SCREW, PROTECTIVE CAP)
  if (ctx.length >= 2) {
    const ctx2 = ctx.slice(0, 2)
    const ctx1 = ctx.slice(0, 1)
    if (tokens.length >= 2) {
      const a = tokens[0]
      const b = tokens[1]
      const last = tokens[tokens.length - 1]
      push(ctx2 + a.slice(0, 2) + last[0])
      push(ctx2 + a[0] + b[0] + last[0])
      push(ctx2 + a.slice(0, 3))
      push(ctx2 + last.slice(0, 3))
      push(ctx1 + a.slice(0, 2) + b.slice(0, 2))
      push(ctx1 + a.slice(0, 2) + last.slice(0, 2))
    } else if (tokens.length === 1) {
      push(ctx2 + tokens[0].slice(0, 3))
      push(ctx1 + tokens[0].slice(0, 4))
    }
    push(ctx2 + padTo5(joined).slice(0, 3))
    push(ctx1 + padTo5(consonants).slice(0, 4))
  }

  // 3. Fallback compressed forms from full label
  push(padTo5(joined))
  push(padTo5(consonants))
  if (tokens.length >= 2) {
    const last = tokens[tokens.length - 1]
    push(tokens[0].slice(0, 2) + last.slice(0, 3))
    push(tokens[0].slice(0, 3) + last.slice(0, 2))
  }

  return candidates
}

/**
 * Generate a unique, readable 5-character uppercase alphanumeric code
 * derived from `label` (and optional `contextCode`, e.g. parent group code).
 */
export function generateUniqueCode5(
  label: string,
  existingCodes: Set<string>,
  contextCode = '',
  isGroup = false
): string {
  const norm = normalizeLookupKey(label)
  const used = existingCodes

  if (isGroup && KNOWN_GROUP_CODES[norm] && !used.has(KNOWN_GROUP_CODES[norm])) {
    return KNOWN_GROUP_CODES[norm]
  }

  const candidates = buildCandidates5(norm, contextCode)
  for (const cand of candidates) {
    if (!used.has(cand)) return cand
  }

  // Deterministic alphanumeric suffix fallback (still strictly 5 chars)
  const base4 = (candidates[0] || padTo5(norm)).slice(0, 4)
  for (let i = 1; i <= 9; i++) {
    const cand = `${base4}${i}`
    if (!used.has(cand)) return cand
  }
  const base3 = base4.slice(0, 3)
  for (let i = 10; i <= 99; i++) {
    const cand = `${base3}${i}`
    if (!used.has(cand)) return cand
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'
  for (const a of chars) {
    for (const b of chars) {
      const cand = `${base3}${a}${b}`
      if (!used.has(cand)) return cand
    }
  }
  throw new Error(`Could not allocate a unique 5-character code for "${label}"`)
}

/** Sanitize a product name segment for use inside a SKU code. */
export function sanitizeSkuSegment(value: string): string {
  return normalizeLabel(value)
    .toUpperCase()
    .replace(/\|\|/g, 'II')
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9.\-/]/g, '')
}

/** Build the canonical SKU using formula: GROUPCODE-SUBGROUPCODE-PRODUCTNAME */
export function buildProductSku(groupCode: string, subgroupCode: string, productName: string): string {
  const g = groupCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  const s = subgroupCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  const n = sanitizeSkuSegment(productName)
  return `${g}-${s}-${n}`
}

/** Detect formula placeholder values like "Group_code+subgroupcode+name" in Excel imports. */
export function isSkuFormulaPlaceholder(value: unknown): boolean {
  const s = String(value ?? '').trim().toLowerCase().replace(/\s+/g, '')
  if (!s) return true
  if (
    s.includes('group_code') ||
    s.includes('groupcode') ||
    s.includes('subgroupcode') ||
    s.includes('subgroup_code') ||
    s === 'auto' ||
    s === 'tbd' ||
    s === 'na' ||
    s === 'n/a' ||
    s === '-'
  ) {
    return true
  }
  return false
}

/**
 * Parse GST from Excel/CSV formats:
 * - decimal fractions like `0.05` -> `5`, `0.12` -> `12`, `0.18` -> `18`, `0.28` -> `28`
 * - integers / strings like `5`, `"5%"`, `12`, `18`, `28`, `0`
 */
export function parseGstRate(raw: unknown, fallback: GSTRate = 5): { valid: boolean; rate: GSTRate } {
  if (raw === '' || raw === null || raw === undefined) {
    return { valid: true, rate: fallback }
  }
  const str = String(raw).trim().replace(/%/g, '').trim()
  if (!str) return { valid: true, rate: fallback }
  const num = Number(str)
  if (!Number.isFinite(num) || num < 0) return { valid: false, rate: fallback }
  const normalized = num > 0 && num < 1 ? Math.round(num * 100) : Math.round(num)
  if (VALID_GST_RATES.has(normalized)) {
    return { valid: true, rate: normalized as GSTRate }
  }
  return { valid: false, rate: fallback }
}

export function parseUom(raw: unknown, fallback: UnitOfMeasurement = 'PCS'): UnitOfMeasurement {
  const s = String(raw ?? '').trim().toUpperCase()
  return (VALID_UOMS.has(s) ? s : fallback) as UnitOfMeasurement
}

/** Case- and whitespace-insensitive column lookup for messy Excel headers (e.g. " PRODUCT Name"). */
export function getRowValue(row: Record<string, unknown>, ...aliases: string[]): unknown {
  const entries = Object.entries(row)
  const normAliases = aliases.map((a) => a.trim().toLowerCase().replace(/\s+/g, ' '))
  for (const alias of normAliases) {
    const match = entries.find(([k]) => k.trim().toLowerCase().replace(/\s+/g, ' ') === alias)
    if (match !== undefined) return match[1]
  }
  return ''
}
