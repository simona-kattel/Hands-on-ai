import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

const draftSchema = z.object({ courseId: z.string().uuid(), content: z.record(z.unknown()) })

async function refreshSlideLinks(content: Record<string, any>): Promise<Record<string, any>> {
  const db = createAdminSupabaseClient()
  const modules = await Promise.all((content.modules || []).map(async (module: Record<string, any>) => ({
    ...module,
    module_pages: await Promise.all((module.module_pages || []).map(async (page: Record<string, any>) => {
      const slides = await Promise.all((Array.isArray(page.content?.slides) ? page.content.slides : []).map(async (slide: Record<string, any>) => {
        if (!slide.path) return slide
        const { data } = await db.storage.from('course-materials').createSignedUrl(String(slide.path), 60 * 60 * 24 * 30)
        return data?.signedUrl ? { ...slide, url: data.signedUrl } : slide
      }))
      return slides.length ? { ...page, content: { ...page.content, slides } } : page
    })),
  })))
  return { ...content, modules }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const auth = await requireRole(req, res, ['ADMIN', 'SUPER_ADMIN'])
  if (!auth) return
  const db = createAdminSupabaseClient()

  if (req.method === 'GET') {
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : ''
    if (!z.string().uuid().safeParse(courseId).success) return jsonError(res, 400, 'Course id is invalid.')
    const [{ data: course, error: courseError }, { data: modules, error: moduleError }, { data: questions, error: questionError }, { data: draft, error: draftError }] = await Promise.all([
      db.from('courses').select('*').eq('id', courseId).single(),
      db.from('modules').select('id,title,description,module_order,day_number,publication_state,module_pages(id,title,page_type,content,page_order,is_required,publication_state)').eq('course_id', courseId).order('module_order').order('page_order', { foreignTable: 'module_pages' }),
      db.from('quiz_questions').select('id,question_text,options,correct_answer,explanation,question_order,is_active').eq('course_id', courseId).is('module_id', null).order('question_order'),
      db.from('course_drafts').select('content,updated_at').eq('course_id', courseId).maybeSingle(),
    ])
    if (courseError || moduleError || questionError || draftError) return jsonError(res, 500, 'Course content could not be loaded.')
    if (!course) return jsonError(res, 404, 'Course not found.')
    const published = { course, modules: modules || [], assessment: questions || [] }
    const content = await refreshSlideLinks((draft?.content || published) as Record<string, any>)
    return res.status(200).json({ content, hasDraft: Boolean(draft), updatedAt: draft?.updated_at || null })
  }

  if (req.method === 'PUT') {
    const parsed = draftSchema.safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Draft content is invalid.')
    const { data: course } = await db.from('courses').select('id,duration_days').eq('id', parsed.data.courseId).maybeSingle()
    if (!course) return jsonError(res, 404, 'Course not found.')
    const { error } = await db.from('course_drafts').upsert({ course_id: parsed.data.courseId, content: parsed.data.content, updated_by: auth.user.id, updated_at: new Date().toISOString() }, { onConflict: 'course_id' })
    if (error) return jsonError(res, 400, 'Draft could not be saved.')
    await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: 'COURSE_DRAFT_SAVED', record_type: 'courses', record_id: parsed.data.courseId })
    return res.status(200).json({ saved: true })
  }

  if (req.method === 'POST') {
    const parsed = z.object({ courseId: z.string().uuid(), action: z.enum(['publish', 'restore-published']).optional() }).safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Course id is invalid.')
    if (parsed.data.action === 'restore-published') {
      const [{ data: publishedCourse, error: courseError }, { data: modules, error: moduleError }, { data: assessment, error: assessmentError }] = await Promise.all([
        db.from('courses').select('*').eq('id', parsed.data.courseId).maybeSingle(),
        db.from('modules').select('id,title,description,module_order,day_number,publication_state,module_pages(id,title,page_type,content,page_order,is_required,publication_state)').eq('course_id', parsed.data.courseId).order('module_order').order('page_order', { foreignTable: 'module_pages' }),
        db.from('quiz_questions').select('id,question_text,options,correct_answer,explanation,question_order,is_active').eq('course_id', parsed.data.courseId).is('module_id', null).order('question_order'),
      ])
      if (courseError || moduleError || assessmentError) return jsonError(res, 500, 'Published course content could not be restored.')
      if (!publishedCourse) return jsonError(res, 404, 'Course not found.')
      if (Number(publishedCourse.duration_days) !== 1) return jsonError(res, 400, 'Restore to published is currently limited to the 1-Day reference course.')
      const { error } = await db.from('course_drafts').upsert({ course_id: parsed.data.courseId, content: { course: publishedCourse, modules: modules || [], assessment: assessment || [] }, updated_by: auth.user.id, updated_at: new Date().toISOString() }, { onConflict: 'course_id' })
      if (error) return jsonError(res, 400, 'The published 1-Day course could not be copied into its draft.')
      await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: 'COURSE_DRAFT_RESTORED_FROM_PUBLISHED', record_type: 'courses', record_id: parsed.data.courseId })
      return res.status(200).json({ restored: true })
    }
    const [{ data: course }, { data: draft }] = await Promise.all([
      db.from('courses').select('duration_days').eq('id', parsed.data.courseId).maybeSingle(),
      db.from('course_drafts').select('content').eq('course_id', parsed.data.courseId).maybeSingle(),
    ])
    if (!course || !draft) return jsonError(res, 404, 'Course draft not found.')
    const content = draft.content as { course?: { duration_days?: number; assessment_config?: { passingPercentage?: number } }; assessment?: Array<{ question_text?: string; options?: string[]; correct_answer?: number }>; modules?: Array<{ title?: string; day_number?: number; module_pages?: Array<{ title?: string; page_type?: string }> }> }
    if (!Array.isArray(content.modules) || !Array.isArray(content.assessment)) return jsonError(res, 400, 'Draft must include modules and assessment questions.')
    if (Number(content.course?.duration_days) !== Number(course.duration_days)) return jsonError(res, 400, 'The existing course duration cannot be changed during publishing.')
    if (content.modules.some(module => !Number.isInteger(module.day_number) || Number(module.day_number) < 1 || Number(module.day_number) > Number(course.duration_days))) return jsonError(res, 400, 'Every module must be assigned to a valid course day.')
    const passing = Number(content.course?.assessment_config?.passingPercentage ?? 60)
    if (!Number.isFinite(passing) || passing < 0 || passing > 100) return jsonError(res, 400, 'The assessment passing percentage must be between 0 and 100.')
    if (Number(course.duration_days) === 1 && content.assessment.length !== 20) return jsonError(res, 400, 'The 1-Day course must have exactly 20 final assessment questions.')
    if (content.assessment.some(q => !q.question_text?.trim() || !Array.isArray(q.options) || q.options.length !== 4 || q.options.some(option => !option?.trim()) || !Number.isInteger(q.correct_answer) || Number(q.correct_answer) < 0 || Number(q.correct_answer) > 3)) return jsonError(res, 400, 'Each final assessment question must have four non-empty options and one correct answer.')
    if (content.modules.some(module => !module.title?.trim() || !Array.isArray(module.module_pages) || module.module_pages.some(page => !page.title?.trim() || !page.page_type))) return jsonError(res, 400, 'Every module and page needs a title and page type.')
    const { data, error } = await db.rpc('publish_course_draft', { p_course_id: parsed.data.courseId, p_actor_id: auth.user.id })
    if (error) return jsonError(res, 400, 'Course draft could not be published. No published content was changed.')
    return res.status(200).json({ published: true, data })
  }
  return jsonError(res, 405, 'Method not allowed.')
}
