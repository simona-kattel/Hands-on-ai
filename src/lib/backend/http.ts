import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient, createRequestSupabaseClient } from './supabase'

export function jsonError(res: NextApiResponse, status: number, error: string): void {
  res.status(status).json({ error })
}

export function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : ''
}

export async function getUser(req: NextApiRequest, res: NextApiResponse): Promise<{ supabase: ReturnType<typeof createRequestSupabaseClient>; user: import('@supabase/supabase-js').User | null }> {
  const supabase = createRequestSupabaseClient(req, res)
  const { data: { user }, error } = await supabase.auth.getUser()
  return { supabase, user: error ? null : user }
}

export async function requireRole(req: NextApiRequest, res: NextApiResponse, roles: Array<'ADMIN' | 'SUPER_ADMIN'> = ['ADMIN', 'SUPER_ADMIN']): Promise<{ supabase: ReturnType<typeof createRequestSupabaseClient>; user: import('@supabase/supabase-js').User; role: 'ADMIN' | 'SUPER_ADMIN' } | null> {
  const { supabase, user } = await getUser(req, res)
  if (!user) { jsonError(res, 401, 'Sign in to continue.'); return null }
  // Table grants are intentionally withheld from browser sessions; role lookup stays server-only.
  const admin = createAdminSupabaseClient()
  const { data: role } = await admin.from('user_roles').select('role').eq('user_id', user.id).in('role', roles).maybeSingle()
  if (!role) { jsonError(res, 403, 'You do not have permission to perform this action.'); return null }
  if (role.role === 'ADMIN') {
    const { data: account } = await admin.from('admin_accounts').select('is_active').eq('user_id', user.id).maybeSingle()
    if (account && !account.is_active) { jsonError(res, 403, 'This administrator account is deactivated.'); return null }
  }
  return { supabase, user, role: role.role as 'ADMIN' | 'SUPER_ADMIN' }
}
