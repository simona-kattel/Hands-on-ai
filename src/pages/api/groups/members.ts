import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const parsed = z.object({ groupId: z.string().uuid(), studentId: z.string().uuid() }).safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Member data is invalid.')
  const db = createAdminSupabaseClient()
  const { data: group } = await db.from('course_groups').select('enrollment_id').eq('id', parsed.data.groupId).maybeSingle()
  if (!group) return jsonError(res, 404, 'Group not found.')
  const { data: owner } = await db.from('group_members').select('id').eq('group_id', parsed.data.groupId).eq('student_id', user.id).maybeSingle()
  if (!owner) return jsonError(res, 403, 'Only group members can add a student.')
  const { data: groupEnrollment } = await db.from('enrollments').select('course_id').eq('id', group.enrollment_id).maybeSingle()
  const { data: enrolled } = await db.from('enrollments').select('id').eq('student_id', parsed.data.studentId).eq('course_id', groupEnrollment?.course_id || '').eq('enrollment_status', 'ACTIVE').maybeSingle()
  if (!enrolled) return jsonError(res, 403, 'The student must have an active enrollment in this course.')
  const { error } = await db.from('group_members').insert({ group_id: parsed.data.groupId, student_id: parsed.data.studentId })
  if (error) return jsonError(res, 400, 'Student could not be added.')
  return res.status(201).json({ added: true })
}
