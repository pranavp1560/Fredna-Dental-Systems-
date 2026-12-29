// Supabase Edge Function: admin-manage-user
// Purpose: Allows an authenticated Main Admin to securely create Auth users + profiles
//          or ban/unban accounts using server-only SUPABASE_SERVICE_ROLE_KEY.
// Deploy via Supabase CLI or MCP: `supabase functions deploy admin-manage-user`

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || ''
  const allowOrigin =
    ALLOWED_ORIGINS.length > 0 && ALLOWED_ORIGINS.includes(origin)
      ? origin
      : origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
        ? origin
        : ALLOWED_ORIGINS[0] || 'https://fredna-dental.pages.dev'
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/
const MARKUP_RE = /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|img|link|style|meta|base|form|input|button|body|html|head|video|audio|source|details|marquee|a|div|span)\b[^>]*>|<!--[\s\S]*?-->|\bon[a-z]+\s*=|\b(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PHONE_RE = /^[0-9+\-() ]+$/
const VALID_PORTAL_ACCESS = new Set(['erp', 'salesman', 'both'])
const VALID_STATUS = new Set(['Active', 'Inactive'])

function isSafeText(val: unknown, maxLen: number, required = false): boolean {
  if (val === undefined || val === null || val === '') return !required
  if (typeof val !== 'string') return false
  if (CONTROL_CHAR_RE.test(val)) return false
  if (required && val.trim().length === 0) return false
  if (val.length > maxLen) return false
  if (MARKUP_RE.test(val)) return false
  return true
}

function jsonResponse(body: Record<string, unknown>, status: number, corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Server configuration error' }, 500, corsHeaders)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Missing or invalid Authorization header' }, 401, corsHeaders)
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    // Verify caller JWT and Main Admin role against live DB
    const token = authHeader.slice(7).trim()
    if (!token) {
      return jsonResponse({ error: 'Invalid session' }, 401, corsHeaders)
    }
    const { data: callerData, error: callerErr } = await admin.auth.getUser(token)
    if (callerErr || !callerData.user) {
      return jsonResponse({ error: 'Invalid session' }, 401, corsHeaders)
    }

    const { data: callerProfile } = await admin
      .from('profiles')
      .select('status, roles(is_main_admin)')
      .eq('id', callerData.user.id)
      .maybeSingle()

    const isMainAdmin =
      callerProfile?.status === 'Active' &&
      Boolean((callerProfile as any)?.roles?.is_main_admin)

    if (!isMainAdmin) {
      return jsonResponse({ error: 'Main Admin access required' }, 403, corsHeaders)
    }

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body' }, 400, corsHeaders)
    }
    const action = body.action

    if (action === 'create') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      // NEVER trim or silently modify password
      const password = typeof body.password === 'string' ? body.password : ''
      const full_name = typeof body.full_name === 'string' ? body.full_name.trim() : ''
      const employee_id = body.employee_id ? String(body.employee_id).trim() : null
      const username = body.username ? String(body.username).trim() : null
      const phone = body.phone ? String(body.phone).trim() : null
      const role_id = typeof body.role_id === 'string' ? body.role_id : ''
      const department = typeof body.department === 'string' ? body.department.trim() : ''
      const portal_access = typeof body.portal_access === 'string' ? body.portal_access : 'erp'
      const status = typeof body.status === 'string' ? body.status : 'Active'
      const assigned_customer_ids = body.assigned_customer_ids

      if (!email || email.length > 254 || CONTROL_CHAR_RE.test(email) || email.includes('..') || !EMAIL_RE.test(email) || MARKUP_RE.test(email)) {
        return jsonResponse({ error: 'Valid email address (max 254 chars) is required' }, 400, corsHeaders)
      }
      if (!password || password.length < 8 || password.length > 128 || CONTROL_CHAR_RE.test(password) || MARKUP_RE.test(password)) {
        return jsonResponse({ error: 'Password must be between 8 and 128 valid characters' }, 400, corsHeaders)
      }
      if (!isSafeText(full_name, 100, true)) {
        return jsonResponse({ error: 'Valid full name (max 100 chars, no HTML/scripts) is required' }, 400, corsHeaders)
      }
      if (!isSafeText(employee_id, 50, false) || !isSafeText(username, 60, false) || !isSafeText(department, 80, false)) {
        return jsonResponse({ error: 'One or more text fields exceed length limits or contain invalid content' }, 400, corsHeaders)
      }
      if (phone && (CONTROL_CHAR_RE.test(phone) || !PHONE_RE.test(phone) || phone.replace(/\D/g, '').length > 15)) {
        return jsonResponse({ error: 'Invalid phone number (max 15 digits)' }, 400, corsHeaders)
      }
      if (!UUID_RE.test(role_id)) {
        return jsonResponse({ error: 'Valid role_id UUID is required' }, 400, corsHeaders)
      }
      if (!VALID_PORTAL_ACCESS.has(portal_access) || !VALID_STATUS.has(status)) {
        return jsonResponse({ error: 'Invalid portal_access or status value' }, 400, corsHeaders)
      }
      if (assigned_customer_ids !== undefined) {
        if (!Array.isArray(assigned_customer_ids) || !assigned_customer_ids.every((id) => typeof id === 'string' && UUID_RE.test(id))) {
          return jsonResponse({ error: 'assigned_customer_ids must be an array of valid UUIDs' }, 400, corsHeaders)
        }
      }

      // Verify target role exists in DB
      const { data: roleRow } = await admin.from('roles').select('id').eq('id', role_id).maybeSingle()
      if (!roleRow) {
        return jsonResponse({ error: 'Specified role does not exist' }, 400, corsHeaders)
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { portal_access, role_id },
        user_metadata: { full_name },
      })
      if (createErr || !created.user) {
        return jsonResponse({ error: 'Unable to create user account. Please verify details and ensure email is not already registered.' }, 400, corsHeaders)
      }

      const { error: profErr } = await admin.from('profiles').insert({
        id: created.user.id,
        employee_id,
        username,
        full_name,
        email,
        phone,
        role_id,
        department,
        portal_access,
        status,
        can_edit_own_draft_orders: body.can_edit_own_draft_orders !== false,
        can_delete_own_draft_orders: Boolean(body.can_delete_own_draft_orders),
        can_view_outstanding: body.can_view_outstanding !== false,
        can_apply_discount: Boolean(body.can_apply_discount),
      })
      if (profErr) {
        await admin.auth.admin.deleteUser(created.user.id)
        return jsonResponse({ error: 'Failed to create user profile. Ensure username/employee ID is unique.' }, 400, corsHeaders)
      }

      if (Array.isArray(assigned_customer_ids) && assigned_customer_ids.length > 0) {
        await admin.from('salesman_customer_assignments').insert(
          assigned_customer_ids.map((cid: string) => ({
            salesman_user_id: created.user.id,
            customer_id: cid,
            assigned_by: callerData.user.id,
          }))
        )
      }

      return jsonResponse({ id: created.user.id }, 200, corsHeaders)
    }

    if (action === 'set_status') {
      const user_id = typeof body.user_id === 'string' ? body.user_id : ''
      const status = typeof body.status === 'string' ? body.status : ''
      if (!UUID_RE.test(user_id) || !VALID_STATUS.has(status)) {
        return jsonResponse({ error: 'Valid user_id UUID and status (Active/Inactive) are required' }, 400, corsHeaders)
      }
      if (user_id === callerData.user.id && status !== 'Active') {
        return jsonResponse({ error: 'Cannot deactivate your own account' }, 400, corsHeaders)
      }
      await admin.from('profiles').update({ status }).eq('id', user_id)
      await admin.auth.admin.updateUserById(user_id, {
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      })
      return jsonResponse({ ok: true }, 200, corsHeaders)
    }

    return jsonResponse({ error: 'Unknown action' }, 400, corsHeaders)
  } catch {
    return jsonResponse({ error: 'Internal server error' }, 500, corsHeaders)
  }
})
