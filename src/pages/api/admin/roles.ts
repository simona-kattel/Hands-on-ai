import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH')
    return jsonError(res, 405, 'Method not allowed.')
  const auth = await requireRole(req, res, ['SUPER_ADMIN'])
  if (!auth) return
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const { data, error } = await db
      .from('user_roles')
      .select('id,user_id,role,created_at')
      .in('role', ['ADMIN', 'SUPER_ADMIN'])
      .order('created_at')
    if (error) return jsonError(res, 500, 'Administrator roles could not be loaded.')
    const userIds = Array.from(new Set((data || []).map((item) => item.user_id)))
    const { data: profiles } = userIds.length
      ? await db.from('profiles').select('id,full_name,email').in('id', userIds)
      : { data: [] }
    const byId = new Map((profiles || []).map((profile) => [profile.id, profile]))
    const { data: accounts } = await db.from('admin_accounts').select('user_id,is_active,deactivated_at')
    const statusById = new Map((accounts || []).map((item) => [item.user_id, item]))
    return res.status(200).json({ administrators: (data || []).filter((item) => item.role !== 'SUPER_ADMIN').map((item) => ({ ...item, profile: byId.get(item.user_id) || null, account: statusById.get(item.user_id) || { is_active: true } })) })
  }
  const parsed = z.object({ userId: z.string().uuid().optional(), role: z.literal('ADMIN').optional(), fullName: z.string().trim().min(2).max(120).optional(), email: z.string().email().max(254).optional(), password: z.string().min(8).max(128).optional(), active: z.boolean().optional() }).safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Administrator data is invalid.')
  const targetId = parsed.data.userId
  if (req.method === 'POST') {
    if (!parsed.data.email || !parsed.data.fullName || !parsed.data.password) return jsonError(res, 400, 'Full name, email, and a password of at least eight characters are required.')
    const targetEmail = parsed.data.email.toLowerCase()
    const { data: existing } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (existing?.users.some((u) => u.email?.toLowerCase() === targetEmail)) return jsonError(res, 409, 'An account with this email already exists.')
    const { data: created, error: createError } = await db.auth.admin.createUser({ email: targetEmail, password: parsed.data.password, email_confirm: true, user_metadata: { full_name: parsed.data.fullName } })
    if (createError || !created.user) return jsonError(res, 400, 'Admin account could not be created. Check the email and password requirements.')
    const target = created.user
    const { error: profileError } = await db.from('profiles').upsert({ id: target.id, full_name: parsed.data.fullName, email: targetEmail }, { onConflict: 'id' })
    const { error: roleError } = await db.from('user_roles').upsert({ user_id: target.id, role: 'ADMIN' }, { onConflict: 'user_id,role', ignoreDuplicates: true })
    await db.from('user_roles').delete().eq('user_id', target.id).eq('role', 'STUDENT')
    const { error: accountError } = await db.from('admin_accounts').upsert({ user_id: target.id, is_active: true, created_by: auth.user.id }, { onConflict: 'user_id' })
    if (profileError || roleError || accountError) return jsonError(res, 500, 'Admin account was created but provisioning failed; inspect Supabase roles and admin_accounts.')
    await db
      .from('admin_audit_log')
      .insert({
        actor_id: auth.user.id,
        action: 'ADMIN_CREATED',
        record_type: 'user_roles',
        record_id: target.id,
        metadata: { target_user_id: target.id, email: targetEmail },
      })
    return res.status(201).json({ created: true, userId: target.id })
  }
  if (!targetId || targetId === auth.user.id) return jsonError(res, 400, 'Choose another administrator account.')
  const { data: superRole } = await db.from('user_roles').select('id').eq('user_id', targetId).eq('role', 'SUPER_ADMIN').maybeSingle()
  if (superRole) return jsonError(res, 403, 'SUPER_ADMIN accounts cannot be modified here.')
  if (req.method === 'PATCH') {
    if (parsed.data.active === undefined) return jsonError(res, 400, 'Account status is required.')
    const { error } = await db.from('admin_accounts').upsert({ user_id: targetId, is_active: parsed.data.active, created_by: auth.user.id, deactivated_at: parsed.data.active ? null : new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) return jsonError(res, 400, 'Administrator status could not be updated.')
    if (!parsed.data.active) await db.auth.admin.signOut(targetId, 'global')
    await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: parsed.data.active ? 'ADMIN_ACTIVATED' : 'ADMIN_DEACTIVATED', record_type: 'admin_accounts', record_id: targetId })
    return res.status(200).json({ updated: true })
  }
  return jsonError(res,405,'Method not allowed.')
}
