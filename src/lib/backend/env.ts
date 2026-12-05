export function getSupabaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!value) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not configured.')
  let parsed: URL
  try { parsed = new URL(value.trim()) } catch { throw new Error('NEXT_PUBLIC_SUPABASE_URL must be a valid project URL.') }
  const path = parsed.pathname.replace(/\/+$/, '')
  // Supabase clients append `/rest/v1`, `/auth/v1`, and `/storage/v1` themselves.
  parsed.pathname = path.endsWith('/rest/v1') ? path.slice(0, -'/rest/v1'.length) || '/' : path || '/'
  parsed.search = ''
  parsed.hash = ''
  return parsed.toString().replace(/\/$/, '')
}

export function getSupabaseAnonKey(): string {
  const value = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!value) throw new Error('Configure NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.')
  return value
}

export function getSupabaseServiceKey(): string {
  const value = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  if (!value) throw new Error('Configure SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY on the server.')
  return value
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY))
}
