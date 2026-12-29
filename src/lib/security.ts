/**
 * Centralized Security & Input Validation Utilities for Fredna Dental ERP.
 * Shared across auth, forms, imports, uploads, and security tests.
 */

export const FIELD_LIMITS = {
  name: 100,
  email: 254,
  phoneDigits: 15,
  phoneRaw: 25,
  address: 250,
  city: 100,
  state: 100,
  productName: 150,
  sku: 50,
  hsn: 20,
  gstin: 15,
  invoiceNumber: 50,
  referenceNumber: 50,
  username: 60,
  department: 80,
  description: 1000,
  notes: 1000,
  reason: 500,
  search: 150,
  passwordMin: 8,
  passwordMax: 128,
  maxUploadBytes: 10 * 1024 * 1024, // 10 MB
} as const

export interface ValidationResult {
  ok: boolean
  error?: string
}

// Unicode control chars (C0/C1 excluding \t \n \r) and null byte \u0000
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/
// Common dangerous HTML/script tags, event handlers, and script URI schemes
const HTML_TAG_REGEX = /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|img|link|style|meta|base|form|input|button|body|html|head|video|audio|source|details|marquee|a|div|span|b|i|u|p|br|hr|table|tr|td|th|h[1-6])\b[^>]*>|<!--[\s\S]*?-->/i
const EVENT_HANDLER_REGEX = /\bon[a-z]+\s*=/i
const SCRIPT_URI_REGEX = /\b(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i
const STRICT_EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function hasControlCharacters(value: string): boolean {
  return CONTROL_CHAR_REGEX.test(value)
}

export function stripControlCharacters(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
}

/**
 * Detects HTML tags, script tags, inline event handlers (onerror/onload/etc.),
 * and javascript:/vbscript:/data:text/html URIs.
 * Does NOT block legitimate business characters like &, ', -, /, (), ., or international letters.
 */
export function containsDangerousMarkup(value: string): boolean {
  if (!value) return false
  return (
    HTML_TAG_REGEX.test(value) ||
    EVENT_HANDLER_REGEX.test(value) ||
    SCRIPT_URI_REGEX.test(value)
  )
}

/**
 * General text validator for business fields.
 */
export function validateTextField(
  value: string,
  label: string,
  options: {
    required?: boolean
    maxLength: number
    allowMarkup?: boolean
    minLength?: number
  }
): ValidationResult {
  const str = String(value ?? '')
  if (hasControlCharacters(str)) {
    return { ok: false, error: `${label} contains invalid control characters.` }
  }
  const trimmed = str.trim()
  if (options.required && trimmed.length === 0) {
    return { ok: false, error: `${label} is required and cannot be blank.` }
  }
  if (trimmed.length === 0) {
    return { ok: true }
  }
  if (options.minLength && trimmed.length < options.minLength) {
    return { ok: false, error: `${label} must be at least ${options.minLength} characters.` }
  }
  if (str.length > options.maxLength) {
    return { ok: false, error: `${label} must not exceed ${options.maxLength} characters.` }
  }
  if (!options.allowMarkup && containsDangerousMarkup(str)) {
    return { ok: false, error: `${label} cannot contain HTML tags or script content.` }
  }
  return { ok: true }
}

/**
 * Strict email validation (max 254 chars, no HTML/script, no control chars, RFC-safe format).
 */
export function validateEmail(email: string, required = true): ValidationResult {
  const raw = String(email ?? '')
  if (hasControlCharacters(raw)) {
    return { ok: false, error: 'Email contains invalid control characters.' }
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    return required ? { ok: false, error: 'Email address is required.' } : { ok: true }
  }
  if (trimmed.length > FIELD_LIMITS.email) {
    return { ok: false, error: `Email must not exceed ${FIELD_LIMITS.email} characters.` }
  }
  if (containsDangerousMarkup(trimmed) || /[<>]/.test(trimmed)) {
    return { ok: false, error: 'Email cannot contain HTML tags or angle brackets.' }
  }
  if (!STRICT_EMAIL_REGEX.test(trimmed) || trimmed.includes('..')) {
    return { ok: false, error: 'Please enter a valid email address.' }
  }
  return { ok: true }
}

/**
 * Password validation. NEVER trims or silently modifies the password.
 */
export function validatePassword(
  password: string,
  options: { isLogin?: boolean } = {}
): ValidationResult {
  const raw = String(password ?? '')
  if (hasControlCharacters(raw)) {
    return { ok: false, error: 'Password contains invalid control characters.' }
  }
  if (raw.length === 0) {
    return { ok: false, error: 'Password is required.' }
  }
  if (raw.length > FIELD_LIMITS.passwordMax) {
    return { ok: false, error: `Password must not exceed ${FIELD_LIMITS.passwordMax} characters.` }
  }
  if (!options.isLogin) {
    if (raw.length < FIELD_LIMITS.passwordMin) {
      return { ok: false, error: `Password must be at least ${FIELD_LIMITS.passwordMin} characters.` }
    }
    if (containsDangerousMarkup(raw)) {
      return { ok: false, error: 'Password cannot contain HTML or script tags.' }
    }
  }
  return { ok: true }
}

/**
 * Phone validation: allows formatting (+, -, spaces, parentheses), max 15 digits.
 */
export function validatePhone(phone: string, required = false): ValidationResult {
  const raw = String(phone ?? '')
  if (hasControlCharacters(raw)) {
    return { ok: false, error: 'Phone number contains invalid control characters.' }
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    return required ? { ok: false, error: 'Phone number is required.' } : { ok: true }
  }
  if (containsDangerousMarkup(trimmed) || !/^[0-9+\-() ]+$/.test(trimmed)) {
    return { ok: false, error: 'Phone number may only contain digits, spaces, +, -, and parentheses.' }
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length > FIELD_LIMITS.phoneDigits) {
    return { ok: false, error: `Phone number must not exceed ${FIELD_LIMITS.phoneDigits} digits.` }
  }
  if (required && digits.length < 7) {
    return { ok: false, error: 'Please enter a valid phone number.' }
  }
  return { ok: true }
}

export function isValidUuidFormat(id?: string | null): boolean {
  return Boolean(id && UUID_REGEX.test(id))
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) for exported Excel/CSV cells.
 */
export function sanitizeSpreadsheetCell(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const cleaned = stripControlCharacters(value)
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`
  }
  return cleaned
}

export function sanitizeSpreadsheetRows<T extends object>(rows: T[]): T[] {
  return rows.map((row) => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(row)) {
      out[k] = sanitizeSpreadsheetCell(v)
    }
    return out as T
  })
}

/**
 * Generates a safe filename for storage paths or downloads.
 */
export function sanitizeFilename(name: string, fallback = 'file'): string {
  const base = stripControlCharacters(String(name || fallback))
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120)
  return base || fallback
}

// ---------------------------------------------------------------------------
// File Upload Validation (Extension + MIME + Size + Magic Bytes)
// ---------------------------------------------------------------------------

const ALLOWED_EXCEL_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv'])
const ALLOWED_EXCEL_MIMES = new Set([
  '',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
  'text/plain',
  'application/octet-stream',
])

const BLOCKED_EXTENSIONS = new Set([
  '.html', '.htm', '.svg', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.php', '.exe', '.bat', '.cmd', '.sh', '.ps1', '.dll', '.msi', '.jar',
])

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx).toLowerCase() : ''
}

function bytesStartWith(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false
  return prefix.every((b, i) => bytes[i] === b)
}

function looksLikeActiveMarkup(bytes: Uint8Array): boolean {
  const sample = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 512)).trimStart()
  return (
    /^<!doctype\s+html/i.test(sample) ||
    /^<html\b/i.test(sample) ||
    /^<svg\b/i.test(sample) ||
    /^<script\b/i.test(sample) ||
    /^<\?xml[^>]*>[\s\S]*?<svg\b/i.test(sample) ||
    /^MZ/.test(sample) || // Windows PE executable
    bytesStartWith(bytes, [0x7f, 0x45, 0x4c, 0x46]) // ELF binary
  )
}

export interface FileValidationResult {
  ok: boolean
  error?: string
  extension?: string
}

/**
 * Validates an uploaded spreadsheet file (.xlsx, .xls, .csv) against extension allowlist,
 * blocked active/executable types, MIME type, size limit, and actual file magic bytes.
 */
export async function validateSpreadsheetUpload(
  file: File,
  maxBytes = FIELD_LIMITS.maxUploadBytes
): Promise<FileValidationResult> {
  if (!file) return { ok: false, error: 'No file selected.' }
  if (file.size === 0) return { ok: false, error: 'The selected file is empty.' }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File size exceeds the ${(maxBytes / (1024 * 1024)).toFixed(0)} MB limit.`,
    }
  }

  const ext = getFileExtension(file.name)
  if (BLOCKED_EXTENSIONS.has(ext) || !ALLOWED_EXCEL_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Only .xlsx, .xls, and .csv files are allowed.' }
  }

  const mime = (file.type || '').toLowerCase()
  if (!ALLOWED_EXCEL_MIMES.has(mime)) {
    return { ok: false, error: `Unsupported file MIME type (${mime}).` }
  }

  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer())
  if (looksLikeActiveMarkup(head)) {
    return { ok: false, error: 'File content rejected: HTML, SVG, script, or executable content detected.' }
  }

  if (ext === '.xlsx') {
    // ZIP archive header: PK\x03\x04
    if (!bytesStartWith(head, [0x50, 0x4b, 0x03, 0x04])) {
      return { ok: false, error: 'Invalid .xlsx file signature.' }
    }
  } else if (ext === '.xls') {
    // OLE2 compound document header: D0 CF 11 E0
    if (!bytesStartWith(head, [0xd0, 0xcf, 0x11, 0xe0])) {
      return { ok: false, error: 'Invalid .xls file signature.' }
    }
  } else if (ext === '.csv') {
    // Reject obvious binary null bytes in CSV
    if (head.includes(0x00)) {
      return { ok: false, error: 'Invalid .csv file: binary content detected.' }
    }
  }

  return { ok: true, extension: ext }
}

// ---------------------------------------------------------------------------
// Client-Side Rate Limiter (Defense-in-Depth against Auth Brute Force)
// ---------------------------------------------------------------------------

interface RateLimitState {
  attempts: number[]
  lockedUntil: number
}

const RATE_LIMIT_PREFIX = 'fds_rl_'

export interface RateLimitStatus {
  allowed: boolean
  retryAfterSeconds: number
  remainingAttempts: number
}

function readRateLimitState(key: string): RateLimitState {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_PREFIX + key)
    if (!raw) return { attempts: [], lockedUntil: 0 }
    const parsed = JSON.parse(raw) as RateLimitState
    return {
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts.filter((n) => typeof n === 'number') : [],
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0,
    }
  } catch {
    return { attempts: [], lockedUntil: 0 }
  }
}

function writeRateLimitState(key: string, state: RateLimitState) {
  try {
    localStorage.setItem(RATE_LIMIT_PREFIX + key, JSON.stringify(state))
  } catch {
    // ignore storage errors
  }
}

export function checkRateLimit(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
  now = Date.now()
): RateLimitStatus {
  const state = readRateLimitState(key)
  if (state.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    }
  }
  if (state.lockedUntil > 0 && state.lockedUntil <= now) {
    resetRateLimit(key)
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: maxAttempts,
    }
  }
  const recent = state.attempts.filter((t) => now - t < windowMs)
  return {
    allowed: recent.length < maxAttempts,
    retryAfterSeconds: 0,
    remainingAttempts: Math.max(0, maxAttempts - recent.length),
  }
}

export function recordRateLimitFailure(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
  lockoutMs = 5 * 60 * 1000,
  now = Date.now()
): RateLimitStatus {
  const state = readRateLimitState(key)
  const recent = state.attempts.filter((t) => now - t < windowMs)
  recent.push(now)
  const lockedUntil = recent.length >= maxAttempts ? now + lockoutMs : 0
  writeRateLimitState(key, { attempts: recent, lockedUntil })
  return {
    allowed: lockedUntil === 0,
    retryAfterSeconds: lockedUntil > now ? Math.ceil((lockedUntil - now) / 1000) : 0,
    remainingAttempts: Math.max(0, maxAttempts - recent.length),
  }
}

export function resetRateLimit(key: string) {
  try {
    localStorage.removeItem(RATE_LIMIT_PREFIX + key)
  } catch {
    // ignore storage errors
  }
}
