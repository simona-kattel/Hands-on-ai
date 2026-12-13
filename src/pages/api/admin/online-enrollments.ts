import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (!['GET', 'PATCH'].includes(req.method || '')) return jsonError(res, 405, 'Method not allowed.')
  const auth = await requireRole(req, res)
  if (!auth) return
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const { data: requests, error } = await db.from('online_course_requests')
      .select('id,student_id,course_id,request_status,requested_at,reviewed_at,enrollment_id,payment_reference,accepted_terms_at,courses(id,title,slug,duration_days)')
      .order('requested_at', { ascending: false })
    if (error) return jsonError(res, 500, 'Online enrollment requests could not be loaded.')
    const studentIds = Array.from(new Set((requests || []).map(item => item.student_id)))
    const enrollmentIds = (requests || []).map(item => item.enrollment_id).filter(Boolean)
    const [{ data: profiles }, { data: enrollments }] = await Promise.all([
      studentIds.length ? db.from('profiles').select('id,full_name,email').in('id', studentIds) : Promise.resolve({ data: [] as any[] }),
      enrollmentIds.length ? db.from('enrollments').select('id,assessment_unlocked,enrollment_status').in('id', enrollmentIds) : Promise.resolve({ data: [] as any[] }),
    ])
    const profileMap = new Map((profiles || []).map(profile => [profile.id, profile]))
    const enrollmentMap = new Map((enrollments || []).map(enrollment => [enrollment.id, enrollment]))
    return res.status(200).json({ requests: (requests || []).map(item => ({ ...item, student: profileMap.get(item.student_id) || null, enrollment: enrollmentMap.get(item.enrollment_id) || null })) })
  }

  const parsed = z.union([
    z.object({ requestId: z.string().uuid(), decision: z.enum(['APPROVED', 'REJECTED']) }),
    z.object({ enrollmentId: z.string().uuid(), assessmentUnlocked: z.boolean() }),
  ]).safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Online course access settings are invalid.')
  if ('requestId' in parsed.data) {
    const { data, error } = await db.rpc('review_online_course_request', { p_request_id: parsed.data.requestId, p_decision: parsed.data.decision, p_admin_id: auth.user.id })
    if (error) return jsonError(res, 400, error.message || 'Request could not be reviewed.')
    return res.status(200).json({ result: data })
  }
  if (parsed.data.assessmentUnlocked) {
    const { data: target, error: targetError } = await db.from('enrollments').select('course_id').eq('id', parsed.data.enrollmentId).eq('enrollment_type', 'ONLINE').maybeSingle()
    if (targetError || !target) return jsonError(res, 404, 'Online enrollment could not be found.')
    const { count, error } = await db.from('quiz_questions').select('id', { count: 'exact', head: true }).eq('course_id', target.course_id).is('module_id', null).eq('is_active', true)
    if (error) return jsonError(res, 500, 'The course assessment could not be checked.')
    if (!count) return jsonError(res, 400, 'Publish this course’s final assessment before unlocking it.')
  }
  const { data: enrollment, error } = await db.from('enrollments').update({ assessment_unlocked: parsed.data.assessmentUnlocked }).eq('id', parsed.data.enrollmentId).eq('enrollment_type', 'ONLINE').select('id,assessment_unlocked').maybeSingle()
  if (error || !enrollment) return jsonError(res, 404, 'Online enrollment could not be updated.')
  await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: parsed.data.assessmentUnlocked ? 'ONLINE_ASSESSMENT_UNLOCKED' : 'ONLINE_ASSESSMENT_LOCKED', record_type: 'enrollments', record_id: enrollment.id })
  return res.status(200).json({ enrollment })
}
