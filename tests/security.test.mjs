import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { build } from 'esbuild'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'

// Minimal localStorage shim for rate-limiter tests in Node
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

// Compile src/lib/security.ts into a temp ESM bundle using esbuild (no new deps)
const outFile = path.resolve('.wrangler/tmp/security.bundle.mjs')
fs.mkdirSync(path.dirname(outFile), { recursive: true })
await build({
  entryPoints: [path.resolve('src/lib/security.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: outFile,
})

const sec = await import(pathToFileURL(outFile).href)

const XSS_PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<iframe src="javascript:alert(1)">',
  '<svg onload=alert(1)>',
  '<a href="https://evil.com/">Click</a>',
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
]

describe('Fredna Dental ERP — Security Hardening Test Suite', () => {
  beforeEach(() => {
    store.clear()
  })

  it('blocks HTML tags, script tags, event handlers, and script URIs in text fields', () => {
    for (const payload of XSS_PAYLOADS) {
      assert.equal(sec.containsDangerousMarkup(payload), true, `Expected markup detection for: ${payload}`)
      const res = sec.validateTextField(payload, 'Name', { required: true, maxLength: 100 })
      assert.equal(res.ok, false, `Expected rejection for: ${payload}`)
    }
  })

  it('allows legitimate business names, addresses, and international characters', () => {
    const validSamples = [
      'Fredna Dental & Implant Care (Pune)',
      'Dr. José Müller — Café Dental',
      "O'Connor & Sons Dental Supply, 12/A M.G. Road",
      'Implant-Kit #45 (Ti-6Al-4V) — 5.0mm × 11.5mm',
    ]
    for (const sample of validSamples) {
      const res = sec.validateTextField(sample, 'Field', { required: true, maxLength: 250 })
      assert.equal(res.ok, true, `Expected valid sample to pass: ${sample}`)
    }
  })

  it('rejects whitespace-only required fields, control chars, and null bytes', () => {
    assert.equal(sec.validateTextField('   \t  ', 'Name', { required: true, maxLength: 100 }).ok, false)
    assert.equal(sec.validateTextField('abc\u0000def', 'Name', { required: true, maxLength: 100 }).ok, false)
    assert.equal(sec.validateTextField('abc\u0007def', 'Name', { required: true, maxLength: 100 }).ok, false)
  })

  it('enforces global character limits on text fields', () => {
    assert.equal(sec.validateTextField('a'.repeat(100), 'Name', { maxLength: sec.FIELD_LIMITS.name }).ok, true)
    assert.equal(sec.validateTextField('a'.repeat(101), 'Name', { maxLength: sec.FIELD_LIMITS.name }).ok, false)
    assert.equal(sec.validateTextField('a'.repeat(1001), 'Notes', { maxLength: sec.FIELD_LIMITS.notes }).ok, false)
    assert.equal(sec.validateTextField('a'.repeat(151), 'Product', { maxLength: sec.FIELD_LIMITS.productName }).ok, false)
    assert.equal(sec.validateTextField('a'.repeat(51), 'SKU', { maxLength: sec.FIELD_LIMITS.sku }).ok, false)
  })

  it('strictly validates emails and rejects XSS / oversized / malformed formats', () => {
    assert.equal(sec.validateEmail('admin@frednadental.com').ok, true)
    assert.equal(sec.validateEmail('not-an-email').ok, false)
    assert.equal(sec.validateEmail('user..bad@example.com').ok, false)
    assert.equal(sec.validateEmail('<script>alert(1)</script>@a.com').ok, false)
    assert.equal(sec.validateEmail(`${'a'.repeat(250)}@example.com`).ok, false)
    assert.equal(sec.validateEmail('   ').ok, false)
  })

  it('validates passwords without trimming and enforces min/max lengths', () => {
    assert.equal(sec.validatePassword('  StrongPass123!  ').ok, true)
    assert.equal(sec.validatePassword('short').ok, false)
    assert.equal(sec.validatePassword('a'.repeat(129)).ok, false)
    assert.equal(sec.validatePassword('<script>alert(1)</script>').ok, false)
    assert.equal(sec.validatePassword('pass\u0000word').ok, false)
    // Login mode allows legacy passwords under 8 chars but still enforces max length and control chars
    assert.equal(sec.validatePassword('legacy', { isLogin: true }).ok, true)
    assert.equal(sec.validatePassword('a'.repeat(129), { isLogin: true }).ok, false)
  })

  it('validates phone numbers (max 15 digits, formatting allowed, no XSS)', () => {
    assert.equal(sec.validatePhone('+91 98765-43210').ok, true)
    assert.equal(sec.validatePhone('+1 (555) 123-4567').ok, true)
    assert.equal(sec.validatePhone('1234567890123456').ok, false)
    assert.equal(sec.validatePhone('<img src=x onerror=alert(1)>').ok, false)
    assert.equal(sec.validatePhone('123abc456').ok, false)
  })

  it('neutralizes spreadsheet formula injection (CWE-1236) and SQLi stays inert text', () => {
    assert.equal(sec.sanitizeSpreadsheetCell('=CMD|\' /C calc\'!A0'), "'=CMD|' /C calc'!A0")
    assert.equal(sec.sanitizeSpreadsheetCell('+SUM(1,1)'), "'+SUM(1,1)")
    assert.equal(sec.sanitizeSpreadsheetCell('@HYPERLINK("http://evil")'), "'@HYPERLINK(\"http://evil\")")
    assert.equal(sec.sanitizeSpreadsheetCell("Normal Dental Guide"), 'Normal Dental Guide')
    // SQLi string is handled safely as plain text / parameterized at DB layer (no markup)
    assert.equal(sec.containsDangerousMarkup("' OR '1'='1"), false)
  })

  it('enforces safe filename sanitization against path traversal', () => {
    assert.equal(sec.sanitizeFilename('../../etc/passwd'), '_.._etc_passwd')
    assert.equal(sec.sanitizeFilename('report<script>.xlsx'), 'report_script_.xlsx')
  })

  it('enforces login brute-force rate limiting and lockout', () => {
    const key = 'login_test_user'
    for (let i = 0; i < 4; i++) {
      const r = sec.recordRateLimitFailure(key, 5, 60_000, 30_000, 1000)
      assert.equal(r.allowed, true)
    }
    const locked = sec.recordRateLimitFailure(key, 5, 60_000, 30_000, 1000)
    assert.equal(locked.allowed, false)
    assert.ok(locked.retryAfterSeconds > 0)
    assert.equal(sec.checkRateLimit(key, 5, 60_000, 2000).allowed, false)
    // After lockout expires
    assert.equal(sec.checkRateLimit(key, 5, 60_000, 40_000).allowed, true)
    sec.resetRateLimit(key)
    assert.equal(sec.checkRateLimit(key, 5, 60_000, 2000).remainingAttempts, 5)
  })

  it('validates spreadsheet uploads by extension, MIME, size, and magic bytes', async () => {
    const makeFile = (name, bytes, type = '') => new File([bytes], name, { type })

    // Valid .xlsx ZIP signature (PK\x03\x04)
    const validXlsx = makeFile(
      'products.xlsx',
      new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
    assert.equal((await sec.validateSpreadsheetUpload(validXlsx)).ok, true)

    // Blocked extensions: .html, .svg, .exe
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('evil.html', '<html></html>', 'text/html'))).ok, false)
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('evil.svg', '<svg></svg>', 'image/svg+xml'))).ok, false)
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('evil.exe', 'MZ....', 'application/octet-stream'))).ok, false)

    // Disguised HTML/SVG renamed to .csv
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('fake.csv', '<script>alert(1)</script>', 'text/csv'))).ok, false)
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('fake.csv', '<!DOCTYPE html><html>', 'text/csv'))).ok, false)
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('fake.xlsx', 'not-a-zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))).ok, false)

    // Valid CSV
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('ok.csv', 'name,sku\nImplant,IMP-01\n', 'text/csv'))).ok, true)

    // Empty file
    assert.equal((await sec.validateSpreadsheetUpload(makeFile('empty.csv', '', 'text/csv'))).ok, false)
  })
})
