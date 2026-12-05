import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const { data, error } = await db.from('student_notes').select('*').eq('student_id', user.id)
    if (error) return jsonError(res, 500, 'Notes could not be loaded.')
    return res.status(200).json({ notes: data })
  }
  if (req.method === 'POST') {
    const parsed = z.object({ enrollmentId: z.string().uuid(), moduleId: z.string().uuid(), content: z.string().max(30000) }).safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Note content is invalid.')
    const { data: enrollment } = await db.from('enrollments').select('id,course_id').eq('id', parsed.data.enrollmentId).eq('student_id', user.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle()
    if (!enrollment) return jsonError(res, 403, 'The enrollment does not belong to you.')
    const { data: module } = await db.from('modules').select('id').eq('id', parsed.data.moduleId).eq('course_id', enrollment.course_id).maybeSingle()
    if (!module) return jsonError(res, 403, 'The module must belong to the enrolled course.')
    const { data, error } = await db.from('student_notes').upsert({ student_id: user.id, enrollment_id: enrollment.id, module_id: module.id, note_content: parsed.data.content, updated_at: new Date().toISOString() }, { onConflict: 'enrollment_id,module_id' }).select().single()
    if (error) return jsonError(res, 400, 'Notes could not be saved.')
    return res.status(200).json({ note: data })
  }
  return jsonError(res, 405, 'Method not allowed.')
}
