import { createHash } from 'crypto'
import type { NextApiRequest } from 'next'
import { createAdminSupabaseClient } from './supabase'

export const GUEST_SESSION_COOKIE = 'hoa_guest_session'
export const hashGuestToken = (token: string): string => createHash('sha256').update(token).digest('hex')

export async function getGuestEnrollment(req: NextApiRequest): Promise<Record<string, any> | null> {
  const token = req.cookies[GUEST_SESSION_COOKIE]
  if (!token) return null
  const { data } = await createAdminSupabaseClient()
    .from('guest_course_sessions')
    .select('enrollment_id,guest_student_id,expires_at,enrollments(id,course_id,cohort_id,current_course_day,enrollment_status,guest_students(id,full_name,email,phone,normalized_email),courses(duration_days),workshop_cohorts(school_workshops(current_day)))')
    .eq('token_hash', hashGuestToken(token))
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()
  if (!data || !data.enrollments) return null
  return data as unknown as Record<string, any>
}
