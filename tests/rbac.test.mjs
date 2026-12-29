import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { build } from 'esbuild'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'

const outFile = path.resolve('.wrangler/tmp/rbac.bundle.mjs')
fs.mkdirSync(path.dirname(outFile), { recursive: true })
await build({
  entryPoints: [path.resolve('src/lib/rbac.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: outFile,
})

const rbac = await import(pathToFileURL(outFile).href)

const makeRole = (isMainAdmin, perms) => ({
  isMainAdmin,
  permissions: Object.entries(perms).map(([module, flags]) => ({
    module,
    label: module,
    view: flags.includes('V'),
    add: flags.includes('A'),
    edit: flags.includes('E'),
    delete: flags.includes('D'),
    approve: flags.includes('Ap'),
    import: flags.includes('Im'),
    export: flags.includes('Ex'),
    print: flags.includes('Pr'),
    bulkPrint: flags.includes('BP'),
    generateInvoice: flags.includes('Inv'),
    special: flags.includes('Sp'),
  })),
})

// Roles mirroring live public.roles + public.role_permissions in thmdfhzcnzjgqqkvzmxb
const roles = {
  mainAdmin: makeRole(true, {}),
  accountsManager: makeRole(false, {
    invoices: ['V', 'A', 'E', 'Ap', 'Ex', 'Pr', 'BP', 'Inv'],
    products: ['V', 'Ex', 'Pr'],
    settings: ['V'],
    reports: ['V', 'A', 'E', 'Im', 'Ex', 'Pr', 'BP', 'Sp'],
  }),
  billingOperator: makeRole(false, {
    invoices: ['V', 'A', 'Ex', 'Pr', 'BP'],
    products: ['V'],
    orders: ['V', 'Pr', 'BP', 'Inv'],
  }),
  salesExecutive: makeRole(false, {
    customers: ['V', 'A', 'E', 'Im', 'Ex'],
    orders: ['V', 'A', 'E', 'Im', 'Ex', 'Pr'],
    invoices: ['V', 'Ex', 'Pr', 'BP'],
    products: ['V'],
  }),
  warehouseManager: makeRole(false, {
    products: ['V', 'A', 'E', 'Im', 'Ex'],
    purchases: ['V', 'A', 'E', 'Im', 'Ex'],
    stockMovement: ['V', 'A', 'E', 'Im', 'Ex', 'Sp'],
    invoices: ['V'],
  }),
}

const activeErpUser = { status: 'Active', portalAccess: 'erp' }
const inactiveUser = { status: 'Inactive', portalAccess: 'erp' }
const salesmanUser = { status: 'Active', portalAccess: 'salesman' }

describe('API Method-Level Authorization & RBAC Suite', () => {
  it('returns 401 for unauthenticated or inactive users across all HTTP methods', () => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(rbac.authorizeHttpMethod(null, roles.mainAdmin, 'products', method).status, 401)
      assert.equal(rbac.authorizeHttpMethod(inactiveUser, roles.mainAdmin, 'products', method).status, 401)
      assert.equal(rbac.authorizeHttpMethod(activeErpUser, null, 'products', method).status, 401)
    }
  })

  it('allows Main Admin permitted HTTP operations and role management', () => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.mainAdmin, 'products', method).status, 200)
    }
    assert.equal(rbac.canModifyRoleOrPermissions(activeErpUser, roles.mainAdmin).status, 200)
  })

  it('enforces method-level permissions for Accounts Manager', () => {
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'invoices', 'GET').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'invoices', 'POST').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'invoices', 'PATCH').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'invoices', 'DELETE').status, 403)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'products', 'GET').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'products', 'POST').status, 403)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'settings', 'GET').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.accountsManager, 'settings', 'PUT').status, 403)
  })

  it('blocks method switching (GET -> POST/PUT/PATCH/DELETE) for Billing Operator', () => {
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.billingOperator, 'products', 'GET').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.billingOperator, 'products', 'POST').status, 403)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.billingOperator, 'products', 'PUT').status, 403)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.billingOperator, 'products', 'PATCH').status, 403)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.billingOperator, 'products', 'DELETE').status, 403)
  })

  it('enforces portal isolation: Salesman-only account cannot mutate ERP modules', () => {
    assert.equal(
      rbac.authorizeHttpMethod(salesmanUser, roles.salesExecutive, 'customers', 'POST', { requireErpPortal: true }).status,
      403
    )
    assert.equal(
      rbac.authorizeHttpMethod(salesmanUser, roles.salesExecutive, 'orders', 'PATCH', { requireErpPortal: true }).status,
      403
    )
  })

  it('enforces Warehouse Manager product/purchase access without invoice mutation or delete', () => {
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.warehouseManager, 'products', 'POST').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.warehouseManager, 'products', 'PATCH').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.warehouseManager, 'products', 'DELETE').status, 403)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.warehouseManager, 'invoices', 'GET').status, 200)
    assert.equal(rbac.authorizeHttpMethod(activeErpUser, roles.warehouseManager, 'invoices', 'POST').status, 403)
  })

  it('prevents non-Main-Admins from escalating privileges or modifying roles/permissions', () => {
    for (const [name, role] of Object.entries(roles)) {
      if (name === 'mainAdmin') continue
      assert.equal(rbac.canModifyRoleOrPermissions(activeErpUser, role).status, 403, `${name} must not modify roles`)
    }
    assert.equal(rbac.canModifyRoleOrPermissions(salesmanUser, roles.mainAdmin).status, 403)
  })
})
