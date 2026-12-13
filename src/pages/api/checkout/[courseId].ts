import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue to payment.')
  const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : ''
  const db = createAdminSupabaseClient()
  const { data: course } = await db.from('courses')
    .select('id,title,description,duration_days,price_npr,payment_qr_path,online_terms,online_class_url,available_online')
    .eq('id', courseId).eq('is_active', true).eq('publication_state', 'PUBLISHED').eq('available_online', true).maybeSingle()
  if (!course) return jsonError(res, 404, 'This course is not currently available.')
  const [{ data: enrollment }, { data: prior }] = await Promise.all([
    db.from('enrollments').select('id').eq('student_id', user.id).eq('course_id', course.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle(),
    db.from('online_course_requests').select('id,request_status').eq('student_id', user.id).eq('course_id', course.id).order('requested_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (enrollment) return jsonError(res, 409, 'You already have access to this course. Open your profile to continue.')
  if (prior?.request_status === 'PENDING') return jsonError(res, 409, 'Your payment request is already waiting for approval. Check your profile for updates.')
  if (prior?.request_status === 'APPROVED') return jsonError(res, 409, 'Your course access has already been approved. Open your profile to continue.')
  if (!course.price_npr || !course.payment_qr_path || !course.online_terms?.trim() || !course.online_class_url) return jsonError(res, 409, 'Online payment is not set up for this course yet. Contact us on WhatsApp for help.')
  const { data: image, error } = await db.storage.from('course-assets').createSignedUrl(course.payment_qr_path, 15 * 60)
  if (error || !image) return jsonError(res, 503, 'The course payment QR is temporarily unavailable.')
  return res.status(200).json({ course: { id: course.id, title: course.title, description: course.description, duration_days: course.duration_days, price_npr: course.price_npr, online_terms: course.online_terms }, paymentQrUrl: image.signedUrl })
}
