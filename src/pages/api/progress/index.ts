import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const { data, error } = await db.from('student_module_progress').select('*').eq('student_id', user.id)
    if (error) return jsonError(res, 500, 'Progress could not be loaded.')
    return res.status(200).json({ progress: data })
  }
  if (req.method === 'POST') {
    const parsed = z.object({ enrollmentId: z.string().uuid(), moduleId: z.string().uuid(), currentPageId: z.string().uuid().nullable().optional(), completedPageIds: z.array(z.string().uuid()).max(500).optional(), isCompleted: z.boolean().optional() }).safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Progress data is invalid.')
    const input = parsed.data
    const { data: enrollment } = await db.from('enrollments').select('id,course_id').eq('id', input.enrollmentId).eq('student_id', user.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle()
    if (!enrollment) return jsonError(res, 403, 'The enrollment does not belong to you.')
    const { data: module } = await db.from('modules').select('id').eq('id', input.moduleId).eq('course_id', enrollment.course_id).maybeSingle()
    if (!module) return jsonError(res, 403, 'The module must belong to the enrolled course.')
    const pageIds = [...(input.completedPageIds || []), ...(input.currentPageId ? [input.currentPageId] : [])]
    if (pageIds.length) {
      const { data: pages } = await db.from('module_pages').select('id').eq('module_id', module.id).in('id', pageIds)
      if (!pages || pages.length !== new Set(pageIds).size) return jsonError(res, 400, 'Progress references a page outside this module.')
    }
    const { data, error } = await db.from('student_module_progress').upsert({ student_id: user.id, enrollment_id: input.enrollmentId, module_id: input.moduleId, current_page_id: input.currentPageId || null, completed_pages: input.completedPageIds || [], is_completed: input.isCompleted || false, completed_at: input.isCompleted ? new Date().toISOString() : null, updated_at: new Date().toISOString() }, { onConflict: 'enrollment_id,module_id' }).select().single()
    if (error) return jsonError(res, 400, 'Progress could not be saved.')
    if (input.isCompleted) {
      const { data: modules } = await db.from('modules').select('id').eq('course_id', enrollment.course_id)
      const { data: completed } = await db.from('student_module_progress').select('module_id').eq('enrollment_id', enrollment.id).eq('is_completed', true)
      if (modules?.length && completed?.length === modules.length) {
        const { error: completionError } = await db.from('enrollments').update({ enrollment_status: 'COMPLETED', completed_at: new Date().toISOString() }).eq('id', enrollment.id).eq('student_id', user.id)
        if (completionError) return jsonError(res, 500, 'Course completion could not be recorded.')
      }
    }
    return res.status(200).json({ progress: data })
  }
  return jsonError(res, 405, 'Method not allowed.')
}
