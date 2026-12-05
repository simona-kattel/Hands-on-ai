import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getSupabaseAnonKey, getSupabaseServiceKey, getSupabaseUrl } from './env'

export function createBrowserSupabaseClient(): SupabaseClient {
  return createClient(getSupabaseUrl(), getSupabaseAnonKey())
}

export function createRequestSupabaseClient(req: NextApiRequest, res: NextApiResponse): SupabaseClient {
  return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      get(name: string) { return req.cookies[name] },
      set(name: string, value: string, options: Record<string, unknown>) {
        res.setHeader('Set-Cookie', [...(Array.isArray(res.getHeader('Set-Cookie')) ? res.getHeader('Set-Cookie') as string[] : res.getHeader('Set-Cookie') ? [String(res.getHeader('Set-Cookie'))] : []), `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${options.maxAge ? `; Max-Age=${options.maxAge}` : ''}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`])
      },
      remove(name: string) {
        res.setHeader('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`)
      },
    },
  })
}

/** Server-only privileged client. Never import this module from browser code. */
export function createAdminSupabaseClient(): SupabaseClient {
  return createClient(getSupabaseUrl(), getSupabaseServiceKey(), { auth: { autoRefreshToken: false, persistSession: false } })
}
