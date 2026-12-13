import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in and enroll to access course content.')
  const db = createAdminSupabaseClient()
  const { data: course, error } = await db.from('courses').select('id,title,slug,description,duration_days').eq('id', req.query.courseId).eq('is_active', true).eq('publication_state', 'PUBLISHED').maybeSingle()
  if (error || !course) return jsonError(res, 404, 'Course not found.')
  const { data: enrollment } = await db.from('enrollments').select('id,cohort_id').eq('course_id', course.id).eq('student_id', user.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle()
  if (!enrollment) return jsonError(res, 403, 'Enroll in this course to access its content.')
  const [{ data: codes }, { data: modules, error: moduleError }] = await Promise.all([
    db.from('course_access_codes').select('day_number').eq('cohort_id', enrollment.cohort_id).eq('redeemed_by', user.id).eq('course_id', course.id),
    db.from('modules').select('id,title,description,module_order,day_number,module_pages(id,title,page_type,content,page_order,is_required)').eq('course_id', course.id).eq('publication_state', 'PUBLISHED').eq('module_pages.publication_state', 'PUBLISHED').order('module_order').order('page_order', { foreignTable: 'module_pages' }),
  ])
  if (moduleError) return jsonError(res, 500, 'Course content could not be loaded.')
  const currentDay = Math.max(1, Math.min(Number((codes || []).reduce((max, code) => Math.max(max, Number(code.day_number) || 0), 0)) || 1, Number(course.duration_days)))
  const accessibleModules = await Promise.all((modules || []).filter((module, index) => Number(module.day_number || (course.duration_days === 1 ? 1 : index < 5 ? 1 : index < 8 ? 2 : 3)) <= currentDay).map(async module => ({ ...module, module_pages: await Promise.all((module.module_pages || []).map(async page => {
    const content = { ...(page.content as Record<string, any>) }
    if (page.page_type === 'FILL_BLANKS') content.blankCount = Array.isArray(content.correctAnswers) ? content.correctAnswers.length : 0
    if (['MCQ', 'IMAGE_SELECTION', 'FILL_BLANKS'].includes(page.page_type)) {
      delete content.correctAnswer
      delete content.correctAnswers
      delete content.explanation
    }
    const slides = await Promise.all((Array.isArray(content.slides) ? content.slides : []).map(async (slide: Record<string, any>) => {
      if (!slide.path) return slide
      const { data } = await db.storage.from('course-materials').createSignedUrl(String(slide.path), 60 * 60 * 24 * 30)
      return data?.signedUrl ? { ...slide, url: data.signedUrl } : slide
    }))
    return { ...page, content: slides.length ? { ...content, slides } : content }
  })) })))
  return res.status(200).json({ course, enrollmentId: enrollment.id, cohortId: enrollment.cohort_id, modules: accessibleModules, unlockedDay: currentDay })
}
