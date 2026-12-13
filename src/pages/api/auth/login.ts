import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createRequestSupabaseClient } from '@/lib/backend/supabase'
import { jsonError } from '@/lib/backend/http'
const input = z.object({ email: z.string().email(), password: z.string().min(1), role: z.enum(['ADMIN', 'SUPER_ADMIN']).optional() })
export default async function handler(req: NextApiRequest,res: NextApiResponse): Promise<void> {
  if(req.method!=='POST') return jsonError(res,405,'Method not allowed.')
  const parsed=input.safeParse(req.body)
  if(!parsed.success) return jsonError(res,400,'Enter a valid email and password.')
  const supabase=createRequestSupabaseClient(req,res)
  const {data,error}=await supabase.auth.signInWithPassword({email:parsed.data.email,password:parsed.data.password})
  if(error) return jsonError(res,401,'Email or password is incorrect.')
  const admin = (await import('@/lib/backend/supabase')).createAdminSupabaseClient()
  const [{ data: roles }, { data: account }] = await Promise.all([
    admin.from('user_roles').select('role').eq('user_id', data.user.id),
    admin.from('admin_accounts').select('is_active').eq('user_id', data.user.id).maybeSingle(),
  ])
  const activeRoles = (roles || []).map(item => item.role).filter(role => role !== 'ADMIN' || !account || account.is_active)
  if (parsed.data.role && !activeRoles.includes(parsed.data.role)) {
    await supabase.auth.signOut()
    return jsonError(res, 403, 'This account cannot sign in to that administrator portal.')
  }
  return res.status(200).json({ user: { id: data.user.id, email: data.user.email }, roles: activeRoles })
}
