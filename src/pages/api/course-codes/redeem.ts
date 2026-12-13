import type { NextApiRequest, NextApiResponse } from 'next'
import { createHash, randomBytes } from 'crypto'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { GUEST_SESSION_COOKIE, hashGuestToken } from '@/lib/backend/guest-session'
import { jsonError, requireRole } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const parsed = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.union([z.string().trim().email().max(254), z.literal('')]).optional().default(''),
    phone: z.string().regex(/^9[78]\d{8}$/),
    code: z.string().trim().min(1).max(40),
    courseId: z.string().uuid().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Enter your full name, a valid 10-digit Nepal mobile number starting with 97 or 98, and workshop access code. Email is optional.')
  try {
    const canonicalCode = parsed.data.code.replace(/[\s-]/g, '').toUpperCase()
    if (!/^[A-Z0-9]{6}$/.test(canonicalCode))
      return jsonError(res, 400, 'Workshop access codes must contain exactly six letters or numbers.')
    if (canonicalCode === 'TESTAI') {
      const auth = await requireRole(req, res, ['ADMIN', 'SUPER_ADMIN'])
      if (!auth) return
      if (!parsed.data.courseId) return jsonError(res, 400, 'Choose a course to preview.')
      const db = createAdminSupabaseClient()
      const { data: course } = await db.from('courses').select('id,slug,duration_days').eq('id', parsed.data.courseId).eq('is_active', true).eq('publication_state', 'PUBLISHED').maybeSingle()
      if (!course) return jsonError(res, 404, 'Choose an active, published course to preview.')
      res.setHeader('Cache-Control', 'private, no-store')
      return res.status(200).json({ redeemed: true, testPreview: true, courseId: course.id, courseSlug: course.slug, durationDays: course.duration_days, studentName: parsed.data.fullName })
    }
    const codeHash = createHash('sha256').update(canonicalCode).digest('hex')
    const db = createAdminSupabaseClient()
    const forwarded = req.headers['x-forwarded-for']
    const clientAddress = (typeof req.headers['x-real-ip'] === 'string' && req.headers['x-real-ip']) ||
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.socket.remoteAddress || 'unknown'
    const ipHash = createHash('sha256').update(clientAddress).digest('hex')
    const identityHash = createHash('sha256').update(`${parsed.data.fullName.toLowerCase().replace(/\s+/g, ' ').trim()}|${parsed.data.phone}|${codeHash}`).digest('hex')
    const { data: allowed, error: limitError } = await db.rpc('allow_guest_code_attempt', { p_ip_hash: ipHash, p_email_hash: identityHash })
    if (limitError) return jsonError(res, 503, 'Course joining is temporarily unavailable. Please try again shortly.')
    if (!allowed) return jsonError(res, 429, 'Too many code attempts. Wait ten minutes before trying again.')
    const { data: enrollment, error } = await db.rpc('redeem_guest_course_access_code', {
      p_code_hash: codeHash,
      p_full_name: parsed.data.fullName,
      p_email: parsed.data.email,
      p_phone: parsed.data.phone,
    })
    if (error) throw error
    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    const { error: sessionError } = await db.from('guest_course_sessions').insert({
      token_hash: hashGuestToken(token),
      enrollment_id: enrollment.enrollment_id,
      guest_student_id: enrollment.guest_student_id,
      expires_at: expiresAt,
    })
    if (sessionError) throw sessionError
    res.setHeader('Set-Cookie', GUEST_SESSION_COOKIE + '=' + encodeURIComponent(token) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000' + (process.env.NODE_ENV === 'production' ? '; Secure' : ''))
    return res.status(200).json({
      redeemed: true,
      enrollmentId: enrollment.enrollment_id,
      courseId: enrollment.course_id,
      dayNumber: enrollment.day_number,
      durationDays: enrollment.duration_days,
      courseSlug: enrollment.course_slug,
      studentName: parsed.data.fullName,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : ''
    const knownErrors: Array<[string, string]> = [
      ['invalid code', 'That workshop access code is invalid. Check it and try again.'],
      ['expired', 'That workshop access code has expired. Ask your workshop organizer for help.'],
      ['revoked', 'That workshop access code has been revoked. Ask your workshop organizer for help.'],
      ['capacity', 'That workshop access code has reached its redemption limit. Ask your workshop organizer for another code.'],
      ['already redeemed', 'That code has already been allocated to a different student identity. Ask your workshop organizer for help.'],
      ['not linked to a workshop cohort', 'This code is not linked to an active workshop cohort.'],
      ['course, workshop, cohort, or day', 'This code does not match the selected workshop course or day.'],
      ['supported published student course', 'This code is assigned to a course that does not have a supported student player. Contact the workshop organizer.'],
      ['available published physical course', 'This code is not assigned to an available physical course. Contact the workshop organizer.'],
      ['valid nepal mobile', 'Enter a 10-digit Nepal mobile number starting with 97 or 98.'],
    ]
    const match = knownErrors.find(([fragment]) => message.includes(fragment))
    return jsonError(res, 400, match?.[1] || 'The code could not be redeemed. Verify the details and workshop code, then try again.')
  }
}
