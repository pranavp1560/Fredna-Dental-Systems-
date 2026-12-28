// Supabase Edge Function: admin-manage-user
// Purpose: Allows an authenticated Main Admin to securely create Auth users + profiles
//          or ban/unban accounts using server-only SUPABASE_SERVICE_ROLE_KEY.
// Deploy once via Supabase CLI or MCP: `supabase functions deploy admin-manage-user`

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    // Verify caller JWT and Main Admin role against live DB
    const token = authHeader.replace('Bearer ', '')
    const { data: callerData, error: callerErr } = await admin.auth.getUser(token)
    if (callerErr || !callerData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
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
      return new Response(JSON.stringify({ error: 'Main Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json()
    const action = body.action

    if (action === 'create') {
      const {
        email,
        password,
        full_name,
        employee_id,
        username,
        phone,
        role_id,
        department,
        portal_access,
        status,
        can_edit_own_draft_orders,
        can_delete_own_draft_orders,
        can_view_outstanding,
        can_apply_discount,
        assigned_customer_ids,
      } = body

      if (!email || !password || String(password).length < 8) {
        return new Response(JSON.stringify({ error: 'Valid email and password (min 8 chars) required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: String(email).trim().toLowerCase(),
        password: String(password),
        email_confirm: true,
        app_metadata: { portal_access: portal_access || 'erp', role_id },
        user_metadata: { full_name },
      })
      if (createErr || !created.user) {
        return new Response(JSON.stringify({ error: createErr?.message || 'Failed to create Auth user' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { error: profErr } = await admin.from('profiles').insert({
        id: created.user.id,
        employee_id: employee_id || null,
        username: username || null,
        full_name,
        email: String(email).trim().toLowerCase(),
        phone: phone || null,
        role_id,
        department: department || '',
        portal_access: portal_access || 'erp',
        status: status || 'Active',
        can_edit_own_draft_orders: can_edit_own_draft_orders ?? true,
        can_delete_own_draft_orders: can_delete_own_draft_orders ?? false,
        can_view_outstanding: can_view_outstanding ?? true,
        can_apply_discount: can_apply_discount ?? false,
      })
      if (profErr) {
        await admin.auth.admin.deleteUser(created.user.id)
        return new Response(JSON.stringify({ error: profErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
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

      return new Response(JSON.stringify({ id: created.user.id }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (action === 'set_status') {
      const { user_id, status } = body
      await admin.from('profiles').update({ status }).eq('id', user_id)
      await admin.auth.admin.updateUserById(user_id, {
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      })
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
