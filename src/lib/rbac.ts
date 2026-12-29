/**
 * Centralized HTTP Method-Level RBAC Authorization Helper.
 * Reuses the existing RoleDefinition & ModuleKey structures from Supabase
 * (public.roles + public.role_permissions) without duplicating RBAC tables.
 */

import type { AppUser, ModuleKey, RoleDefinition, RoleModulePermission } from '@/types/erp'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type PermissionAction =
  | 'view'
  | 'add'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'import'
  | 'export'
  | 'print'
  | 'bulkPrint'
  | 'generateInvoice'
  | 'special'

export interface AuthorizationDecision {
  allowed: boolean
  status: 200 | 401 | 403
  reason: string
}

/**
 * Maps an HTTP method to the required RBAC permission action for a module.
 */
export function httpMethodToAction(method: HttpMethod): PermissionAction {
  switch (method) {
    case 'GET':
      return 'view'
    case 'POST':
      return 'add'
    case 'PUT':
    case 'PATCH':
      return 'edit'
    case 'DELETE':
      return 'delete'
  }
}

/**
 * Evaluates whether a user + role is authorized to perform an action on a module.
 * Always fails closed (401 for unauthenticated/inactive, 403 for unauthorized).
 * Note: Frontend checks are defense-in-depth ONLY — authoritative enforcement
 * lives in Supabase RLS policies, transactional RPCs, and Edge Functions.
 */
export function authorizeModuleAction(
  user: Pick<AppUser, 'status' | 'portalAccess'> | null | undefined,
  role: Pick<RoleDefinition, 'isMainAdmin' | 'permissions'> | null | undefined,
  module: ModuleKey,
  action: PermissionAction,
  options: { requireErpPortal?: boolean } = {}
): AuthorizationDecision {
  if (!user || user.status !== 'Active' || !role) {
    return { allowed: false, status: 401, reason: 'Authentication required (active session missing).' }
  }
  if (options.requireErpPortal && user.portalAccess === 'salesman') {
    return { allowed: false, status: 403, reason: 'Forbidden: Salesman portal accounts cannot access ERP operations.' }
  }
  // Never assume roles bypass checks blindly — respect isMainAdmin from trusted DB role record
  if (role.isMainAdmin) {
    return { allowed: true, status: 200, reason: 'Allowed by Main Admin role.' }
  }
  const perm: RoleModulePermission | undefined = role.permissions.find((p) => p.module === module)
  if (!perm || !perm[action]) {
    return {
      allowed: false,
      status: 403,
      reason: `Forbidden: missing '${module}.${action}' permission.`,
    }
  }
  return { allowed: true, status: 200, reason: `Allowed by '${module}.${action}' permission.` }
}

/**
 * Evaluates an HTTP method-level authorization request against a module.
 */
export function authorizeHttpMethod(
  user: Pick<AppUser, 'status' | 'portalAccess'> | null | undefined,
  role: Pick<RoleDefinition, 'isMainAdmin' | 'permissions'> | null | undefined,
  module: ModuleKey,
  method: HttpMethod,
  options: { requireErpPortal?: boolean } = {}
): AuthorizationDecision {
  const action = httpMethodToAction(method)
  return authorizeModuleAction(user, role, module, action, options)
}

/**
 * Prevents privilege escalation checks (mirrors Postgres trigger trg_prevent_profile_privilege_escalation).
 */
export function canModifyRoleOrPermissions(
  user: Pick<AppUser, 'status' | 'portalAccess'> | null | undefined,
  role: Pick<RoleDefinition, 'isMainAdmin'> | null | undefined
): AuthorizationDecision {
  if (!user || user.status !== 'Active' || !role) {
    return { allowed: false, status: 401, reason: 'Authentication required.' }
  }
  if (user.portalAccess === 'salesman' || !role.isMainAdmin) {
    return { allowed: false, status: 403, reason: 'Forbidden: only Main Admin may modify roles or permissions.' }
  }
  return { allowed: true, status: 200, reason: 'Allowed: Main Admin role.' }
}
