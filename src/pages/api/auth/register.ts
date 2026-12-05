import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getSupabaseAnonKey, getSupabaseUrl } from '@/lib/backend/env'
import { createClient } from '@supabase/supabase-js'
import { sendAdminEmail } from '@/lib/backend/mail'
import { cleanText, jsonError } from '@/lib/backend/http'

const input = z.object({ name: z.string().min(2).max(120), email: z.string().email().max(254), password: z.string().min(8).max(128) })
export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const parsed = input.safeParse({ name: cleanText(req.body?.name,120), email: cleanText(req.body?.email,254).toLowerCase(), password: req.body?.password })
  if (!parsed.success) return jsonError(res,400,'Enter a valid name, email, and password of at least eight characters.')
  try {
    const publicAuth = createClient(getSupabaseUrl(), getSupabaseAnonKey())
    const { data, error } = await publicAuth.auth.signUp({ email: parsed.data.email, password: parsed.data.password, options: { data: { full_name: parsed.data.name }, emailRedirectTo: process.env.EMAIL_CONFIRMATION_REDIRECT_URL } })
    if (error) return jsonError(res,400,error.message)
    if (!data.user) return jsonError(res,400,'Account could not be created.')
    // Ensure the profile and STUDENT role are provisioned even if the Auth trigger is unavailable.
    const admin = createAdminSupabaseClient()
    const { error: profileError } = await admin.from('profiles').upsert({ id: data.user.id, full_name: parsed.data.name, email: parsed.data.email }, { onConflict: 'id' })
    if (profileError) console.error('Profile trigger fallback failed:', profileError)
    const { error: roleError } = await admin.from('user_roles').upsert({ user_id: data.user.id, role: 'STUDENT' }, { onConflict: 'user_id,role', ignoreDuplicates: true })
    if (roleError) console.error('Student role trigger fallback failed:', roleError)
    let emailSent = false
    try { emailSent = await sendAdminEmail({ subject: 'New Hands On AI student', text: `A student account was registered.\nName: ${parsed.data.name}\nEmail: ${parsed.data.email}` }) } catch (mailError) { console.error('Student registration notification failed:', mailError) }
    return res.status(201).json({ user: { id: data.user.id, email: data.user.email }, emailSent, message: data.session ? 'Account created.' : 'Account created. Check your email to confirm it, then sign in.' })
  } catch (error) { console.error('Registration failed:',error); return jsonError(res,503,'Authentication is not configured.') }
}
