import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { getUser, jsonError } from '@/lib/backend/http'

type Row = Record<string, any>

function hideActivityAnswers(modules: Row[]): Row[] {
  return modules.map(module => ({ ...module, module_pages: (module.module_pages || []).map((page: Row) => {
    if (!['MCQ', 'IMAGE_SELECTION'].includes(page.page_type)) return page
    const content = { ...(page.content || {}) }
    delete content.correctAnswer
    delete content.explanation
    return { ...page, content }
  }) }))
}

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
  const db = createAdminSupabaseClient()
  const session = await getGuestEnrollment(req)
  const guestEnrollment = session?.enrollments as Row | undefined

  if (guestEnrollment && ['ACTIVE', 'COMPLETED'].includes(guestEnrollment.enrollment_status)) {
    const [{ data: course, error }, { data: progress }] = await Promise.all([
      db.from('courses').select('id,title,slug,duration_days,assessment_config').eq('id', guestEnrollment.course_id).eq('is_active', true).eq('publication_state', 'PUBLISHED').maybeSingle(),
      db.from('guest_course_progress').select('completed_modules,responses,state,updated_at').eq('enrollment_id', guestEnrollment.id).maybeSingle(),
    ])
    if (error || !course) return jsonError(res, 404, 'The assigned course is unavailable.')
    if (!((course.slug === '1-day-hands-on-ai' && Number(course.duration_days) === 1) || (course.slug === '3-day-hands-on-ai' && Number(course.duration_days) === 3))) return jsonError(res, 422, 'This course offering does not have a matching student course player. Contact the workshop organizer.')
    const [{ data: modules, error: modulesError }, { data: questions, error: questionsError }] = await Promise.all([
      db.from('modules').select('id,title,description,module_order,day_number,module_pages(id,title,page_type,content,page_order,is_required)').eq('course_id', course.id).eq('publication_state', 'PUBLISHED').eq('module_pages.publication_state', 'PUBLISHED').order('module_order').order('page_order', { foreignTable: 'module_pages' }),
      db.from('quiz_questions').select('id,question_text,options,question_order').eq('course_id', course.id).is('module_id', null).eq('is_active', true).order('question_order'),
    ])
    if (modulesError || questionsError) return jsonError(res, 500, 'Published course content could not be loaded.')
    const cohort = guestEnrollment.workshop_cohorts as Row | undefined
    const workshop = cohort?.school_workshops as Row | undefined
    const currentDay = Math.max(1, Math.min(Number(workshop?.current_day) || 1, Number(course.duration_days)))
    const unlocked = (modules || []).filter((module, index) => Number(module.day_number || (course.duration_days === 1 ? 1 : index < 5 ? 1 : index < 8 ? 2 : 3)) <= currentDay)
    return res.status(200).json({ course, modules: hideActivityAnswers(unlocked), assessment: questions || [], enrollmentId: guestEnrollment.id, currentDay, student: guestEnrollment.guest_students, mode: 'guest', progress: progress || { completed_modules: [], responses: {}, state: {} } })
  }

  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in or join with your workshop code to access this course.')
  let enrollmentQuery = db.from('enrollments').select('id,course_id,cohort_id,enrollment_status,enrolled_at,courses(id,title,slug,description,duration_days,assessment_config),workshop_cohorts(current_day,school_workshops(current_day))').eq('student_id', user.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).order('enrolled_at', { ascending: false }).limit(1)
  if (typeof req.query.courseId === 'string') enrollmentQuery = db.from('enrollments').select('id,course_id,cohort_id,enrollment_status,enrolled_at,courses(id,title,slug,description,duration_days,assessment_config),workshop_cohorts(current_day,school_workshops(current_day))').eq('student_id', user.id).eq('course_id', req.query.courseId).in('enrollment_status', ['ACTIVE', 'COMPLETED']).limit(1)
  const { data: rows, error: enrollmentError } = await enrollmentQuery
  const registered = rows?.[0] as Row | undefined
  const course = registered?.courses as Row | undefined
  if (enrollmentError || !registered || !course) return jsonError(res, 403, 'No active course enrollment was found for this account.')
  if (!((course.slug === '1-day-hands-on-ai' && Number(course.duration_days) === 1) || (course.slug === '3-day-hands-on-ai' && Number(course.duration_days) === 3))) return jsonError(res, 422, 'This course offering does not have a matching student course player.')
  const [{ data: modules, error: modulesError }, { data: questions, error: questionsError }, { data: rowsProgress }, { data: profile }] = await Promise.all([
    db.from('modules').select('id,title,description,module_order,day_number,module_pages(id,title,page_type,content,page_order,is_required)').eq('course_id', course.id).eq('publication_state', 'PUBLISHED').eq('module_pages.publication_state', 'PUBLISHED').order('module_order').order('page_order', { foreignTable: 'module_pages' }),
    db.from('quiz_questions').select('id,question_text,options,question_order').eq('course_id', course.id).is('module_id', null).eq('is_active', true).order('question_order'),
    db.from('student_module_progress').select('module_id,is_completed,current_page_id,responses,state,updated_at').eq('enrollment_id', registered.id).eq('student_id', user.id).order('updated_at', { ascending: false }),
    db.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ])
  if (modulesError || questionsError) return jsonError(res, 500, 'Published course content could not be loaded.')
  const cohort = registered.workshop_cohorts as Row | undefined
  const workshop = cohort?.school_workshops as Row | undefined
  const currentDay = Math.max(1, Math.min(Number(workshop?.current_day || cohort?.current_day) || 1, Number(course.duration_days)))
  const unlocked = (modules || []).filter((module, index) => Number(module.day_number || (course.duration_days === 1 ? 1 : index < 5 ? 1 : index < 8 ? 2 : 3)) <= currentDay)
  const progressRows = rowsProgress || []
  const completed = unlocked.flatMap((module, index) => progressRows.some(row => row.module_id === module.id && row.is_completed) ? [index] : [])
  const latest = progressRows[0]
  const storedState = latest?.state || {}
  const storedModuleIndex = Number(storedState.moduleIndex)
  const lastModuleIndex = latest ? unlocked.findIndex(module => module.id === latest.module_id) : 0
  const moduleIndex = Number.isFinite(storedModuleIndex) && storedModuleIndex >= unlocked.length ? unlocked.length : Math.max(0, lastModuleIndex)
  const currentModule = unlocked[Math.min(moduleIndex, Math.max(0, unlocked.length - 1))]
  const storedPageIndex = Number(storedState.pageIndex)
  const pageIndex = moduleIndex >= unlocked.length ? Math.max(0, storedPageIndex || 0) : currentModule?.module_pages.findIndex((page: Row) => page.id === latest?.current_page_id) ?? 0
  const responses = latest?.responses || {}
  const state = { ...storedState, moduleIndex: Math.max(0, moduleIndex), pageIndex: Math.max(0, pageIndex) }
  return res.status(200).json({ course, modules: hideActivityAnswers(unlocked), assessment: questions || [], enrollmentId: registered.id, currentDay, student: { full_name: profile?.full_name || user.user_metadata?.full_name || 'Student' }, mode: 'registered', progress: { completed_modules: completed, responses, state } })
}
