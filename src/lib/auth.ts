import { supabase } from '@/lib/supabase'
import type { AppUser, ModuleKey, RoleDefinition, RoleModulePermission } from '@/types/erp'

export const PORTAL_STORAGE_KEY = 'fredna_active_portal'

export type PortalType = 'erp' | 'salesman'

interface DbRolePermissionRow {
  module_key: ModuleKey
  label: string
  special_label: string | null
  can_view: boolean
  can_add: boolean
  can_edit: boolean
  can_delete: boolean
  can_approve: boolean
  can_import: boolean
  can_export: boolean
  can_print: boolean
  can_bulk_print: boolean
  can_generate_invoice: boolean
  can_special: boolean
}

interface DbRoleRow {
  id: string
  name: string
  description: string
  color: RoleDefinition['color']
  is_main_admin: boolean
  is_system: boolean
  role_permissions?: DbRolePermissionRow[]
}

interface DbProfileRow {
  id: string
  employee_id: string | null
  username: string | null
  full_name: string
  email: string
  phone: string | null
  department: string
  portal_access: AppUser['portalAccess']
  status: AppUser['status']
  can_edit_own_draft_orders: boolean
  can_delete_own_draft_orders: boolean
  can_view_outstanding: boolean
  can_apply_discount: boolean
  last_active_at: string | null
  roles: DbRoleRow | DbRoleRow[] | null
}

export interface AuthenticatedContext {
  user: AppUser
  role: RoleDefinition
}

export function formatAuthError(error: unknown, fallback = 'Unable to complete authentication request.'): string {
  const msg = error instanceof Error ? error.message : String((error as { message?: string })?.message || '')
  const lower = msg.toLowerCase()
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('user not found') ||
    lower.includes('invalid password') ||
    lower.includes('email not confirmed')
  ) {
    return 'Invalid email or password. Please check your credentials and try again.'
  }
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return 'An account with these details could not be registered. Please verify or sign in.'
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return 'Network error: unable to reach the authentication server. Check your internet connection and retry.'
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (lower.includes('session') && lower.includes('expired')) {
    return 'Your session has expired. Please sign in again.'
  }
  return fallback
}

export function isSalesmanEligible(user: Pick<AppUser, 'portalAccess' | 'role'>): boolean {
  return user.portalAccess === 'salesman' || user.portalAccess === 'both' || user.role === 'Sales Executive'
}

export function isErpEligible(user: Pick<AppUser, 'portalAccess'>): boolean {
  return user.portalAccess !== 'salesman'
}

export async function fetchAuthenticatedProfile(userId: string): Promise<{
  ok: true
  data: AuthenticatedContext
} | {
  ok: false
  message: string
}> {
  const { data, error } = await supabase
    .from('profiles')
    .select(`
      id,
      employee_id,
      username,
      full_name,
      email,
      phone,
      department,
      portal_access,
      status,
      can_edit_own_draft_orders,
      can_delete_own_draft_orders,
      can_view_outstanding,
      can_apply_discount,
      last_active_at,
      roles (
        id,
        name,
        description,
        color,
        is_main_admin,
        is_system,
        role_permissions (
          module_key,
          label,
          special_label,
          can_view,
          can_add,
          can_edit,
          can_delete,
          can_approve,
          can_import,
          can_export,
          can_print,
          can_bulk_print,
          can_generate_invoice,
          can_special
        )
      )
    `)
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    return { ok: false, message: formatAuthError(error, 'Failed to load user profile and permissions.') }
  }

  if (!data) {
    return {
      ok: false,
      message: 'No ERP staff profile is linked to this account. Contact Main Admin.',
    }
  }

  const row = data as unknown as DbProfileRow
  const roleRow = Array.isArray(row.roles) ? row.roles[0] : row.roles
  if (!roleRow) {
    return { ok: false, message: 'No role is assigned to this account. Contact Main Admin.' }
  }

  const { data: assignments } = await supabase
    .from('salesman_customer_assignments')
    .select('customer_id')
    .eq('salesman_user_id', userId)

  const permissions: RoleModulePermission[] = (roleRow.role_permissions || []).map((p) => ({
    module: p.module_key,
    label: p.label,
    specialLabel: p.special_label ?? undefined,
    view: Boolean(p.can_view),
    add: Boolean(p.can_add),
    edit: Boolean(p.can_edit),
    delete: Boolean(p.can_delete),
    approve: Boolean(p.can_approve),
    import: Boolean(p.can_import),
    export: Boolean(p.can_export),
    print: Boolean(p.can_print),
    bulkPrint: Boolean(p.can_bulk_print),
    generateInvoice: Boolean(p.can_generate_invoice),
    special: Boolean(p.can_special),
  }))

  const role: RoleDefinition = {
    id: roleRow.id,
    name: roleRow.name,
    description: roleRow.description,
    isMainAdmin: roleRow.is_main_admin,
    isSystem: roleRow.is_system,
    color: roleRow.color,
    permissions,
  }

  const user: AppUser = {
    id: row.id,
    employeeId: row.employee_id ?? undefined,
    username: row.username ?? undefined,
    portalAccess: row.portal_access,
    assignedCustomerIds: (assignments || []).map((a: { customer_id: string }) => a.customer_id),
    canEditOwnDraftOrders: row.can_edit_own_draft_orders,
    canDeleteOwnDraftOrders: row.can_delete_own_draft_orders,
    canViewOutstanding: row.can_view_outstanding,
    canApplyDiscount: row.can_apply_discount,
    name: row.full_name,
    email: row.email,
    phone: row.phone ?? undefined,
    role: roleRow.name,
    department: row.department,
    status: row.status,
    permissions: permissions.filter((p) => p.view).map((p) => p.module),
    lastActive: row.last_active_at ?? undefined,
  }

  return { ok: true, data: { user, role } }
}

export function getSavedPortalHint(): PortalType | null {
  try {
    const val = sessionStorage.getItem(PORTAL_STORAGE_KEY)
    return val === 'erp' || val === 'salesman' ? val : null
  } catch {
    return null
  }
}

export function setSavedPortalHint(portal: PortalType | null) {
  try {
    if (portal) sessionStorage.setItem(PORTAL_STORAGE_KEY, portal)
    else sessionStorage.removeItem(PORTAL_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}
