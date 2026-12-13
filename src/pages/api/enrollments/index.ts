import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const [{ data: enrollments, error }, { data: requests, error: requestError }] = await Promise.all([
      db.from('enrollments').select('id,course_id,enrollment_status,enrollment_type,assessment_unlocked,enrolled_at,completed_at,courses(id,title,slug,duration_days,online_class_url)').eq('student_id', user.id).order('enrolled_at', { ascending: false }),
      db.from('online_course_requests').select('id,course_id,request_status,requested_at,reviewed_at,enrollment_id,courses(id,title,slug,duration_days)').eq('student_id', user.id).order('requested_at', { ascending: false }),
    ])
    if (error || requestError) return jsonError(res, 500, 'Your courses could not be loaded.')
    return res.status(200).json({ enrollments, requests })
  }
  if (req.method === 'POST') {
    const parsed = z.object({ courseId: z.string().uuid(), termsAccepted: z.literal(true), paymentReference: z.string().trim().min(3).max(100) }).safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Accept the course terms and add your payment reference.')
    const { data: course } = await db.from('courses').select('id,price_npr,payment_qr_path,online_terms,online_class_url,available_online').eq('id', parsed.data.courseId).eq('is_active', true).eq('publication_state', 'PUBLISHED').eq('available_online', true).maybeSingle()
    if (!course) return jsonError(res, 404, 'This course is not available for enrollment.')
    if (!course.price_npr || !course.payment_qr_path || !course.online_terms?.trim() || !course.online_class_url) return jsonError(res, 409, 'Online checkout is not ready for this course. Contact us for help.')
    const { data: active } = await db.from('enrollments').select('id').eq('student_id', user.id).eq('course_id', course.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle()
    if (active) return jsonError(res, 409, 'You already have access to this course.')
    const { data: prior } = await db.from('online_course_requests').select('id,request_status').eq('student_id', user.id).eq('course_id', course.id).order('requested_at', { ascending: false }).limit(1).maybeSingle()
    if (prior?.request_status === 'PENDING') return res.status(200).json({ request: prior, message: 'Your request is already waiting for review.' })
    if (prior?.request_status === 'APPROVED') return res.status(200).json({ request: prior, message: 'Your request was already approved.' })
    const { data: request, error } = await db.from('online_course_requests').insert({ student_id: user.id, course_id: course.id, accepted_terms_at: new Date().toISOString(), payment_reference: parsed.data.paymentReference }).select('id,course_id,request_status,requested_at,payment_reference').single()
    if (error) return jsonError(res, 400, 'Your enrollment request could not be submitted.')
    await db.from('admin_notifications').insert({ event_type: 'online_enrollment_request', title: 'Online course access requested', message: 'A student requested online course access.', related_record_id: request.id })
    return res.status(201).json({ request, message: 'Request sent. An administrator will review your eligibility.' })
  }
  return jsonError(res, 405, 'Method not allowed.')
}
