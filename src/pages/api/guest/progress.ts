import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { getUser, jsonError } from '@/lib/backend/http'
import { validateCompletedModules } from '@/lib/backend/validate-course-progress'

const progressInput = z.object({
  completedModules: z.array(z.number().int().min(0).max(12)).max(13),
  responses: z.record(z.string().max(30000)),
  state: z.record(z.unknown()).default({}),
})

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const session = await getGuestEnrollment(req)
  const enrollment = session?.enrollments as Record<string, any> | undefined
  const db = createAdminSupabaseClient()
  if (!enrollment) {
    const { user } = await getUser(req, res)
    if (!user) return jsonError(res, 401, 'Sign in or join with your workshop code to save course progress.')
    if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
    const parsed = progressInput.extend({ courseId: z.string().uuid() }).safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Course progress is invalid.')
    const { data: registeredEnrollment } = await db.from('enrollments').select('id,course_id,cohort_id,enrollment_type,workshop_cohorts(current_day,school_workshops(current_day))').eq('student_id', user.id).eq('course_id', parsed.data.courseId).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle()
    if (!registeredEnrollment) return jsonError(res, 403, 'This course enrollment does not belong to your account.')
    const { data: modules, error: modulesError } = await db.from('modules').select('id,module_order,day_number,module_pages(id,title,page_order,page_type,content,is_required)').eq('course_id', registeredEnrollment.course_id).eq('publication_state', 'PUBLISHED').eq('module_pages.publication_state', 'PUBLISHED').order('module_order').order('page_order', { foreignTable: 'module_pages' })
    if (modulesError || !modules?.length) return jsonError(res, 500, 'Published course progress could not be loaded.')
    const cohort = registeredEnrollment.workshop_cohorts as Record<string, any> | undefined
    const workshop = cohort?.school_workshops as Record<string, any> | undefined
    const duration = Number((await db.from('courses').select('duration_days').eq('id', registeredEnrollment.course_id).single()).data?.duration_days || 1)
    const activeDay = registeredEnrollment.enrollment_type === 'ONLINE' ? duration : Math.max(1, Math.min(Number(workshop?.current_day || cohort?.current_day) || 1, duration))
    const unlocked = modules.filter((module, index) => Number(module.day_number || (duration === 1 ? 1 : index < 5 ? 1 : index < 8 ? 2 : 3)) <= activeDay)
    const { data: existingProgress } = await db.from('student_module_progress').select('module_id,is_completed').eq('enrollment_id', registeredEnrollment.id)
    const legacyCompleted = unlocked.flatMap((module,index) => existingProgress?.some(row => row.module_id === module.id && row.is_completed) ? [index] : [])
    const newlyCompleted = parsed.data.completedModules.filter(index => !legacyCompleted.includes(index))
    if (!await validateCompletedModules(db, registeredEnrollment.id, unlocked as any, newlyCompleted, parsed.data.responses, parsed.data.state, { studentId: user.id })) return jsonError(res, 400, 'Complete each required activity before marking its module complete.')
    const requestedModuleIndex = Math.max(0, Number(parsed.data.state.moduleIndex) || 0)
    const isAtAssessment = requestedModuleIndex >= unlocked.length
    const moduleIndex = Math.max(0, Math.min(requestedModuleIndex, unlocked.length - 1))
    const pageIndex = Math.max(0, Number(parsed.data.state.pageIndex) || 0)
    for (let index = 0; index < unlocked.length; index++) {
      const module = unlocked[index]
      const pages = module.module_pages || []
      const isCompleted = parsed.data.completedModules.includes(index)
      const alreadyCompleted = existingProgress?.some(row => row.module_id === module.id && row.is_completed)
      if (index !== moduleIndex && (!isCompleted || alreadyCompleted)) continue
      if (index === moduleIndex && alreadyCompleted && !isAtAssessment && !newlyCompleted.includes(index)) continue
      const completedPages = isCompleted ? pages.map((page: Record<string, any>) => page.id) : index < moduleIndex ? pages.map((page: Record<string, any>) => page.id) : index === moduleIndex ? pages.slice(0, pageIndex).map((page: Record<string, any>) => page.id) : []
      const currentPage = index === moduleIndex ? pages[isAtAssessment ? Math.max(0, pages.length - 1) : Math.min(pageIndex, Math.max(pages.length - 1, 0))]?.id : isCompleted ? pages[pages.length - 1]?.id : null
      const { error } = await db.from('student_module_progress').upsert({ student_id: user.id, enrollment_id: registeredEnrollment.id, module_id: module.id, current_page_id: currentPage || null, completed_pages: completedPages, is_completed: isCompleted, completed_at: isCompleted ? new Date().toISOString() : null, responses: parsed.data.responses, state: parsed.data.state, updated_at: new Date().toISOString() }, { onConflict: 'enrollment_id,module_id' })
      if (error) return jsonError(res, 500, 'Course progress could not be saved.')
    }
    if (unlocked.length === modules.length && unlocked.every((_, index) => parsed.data.completedModules.includes(index))) await db.from('enrollments').update({ enrollment_status: 'COMPLETED', completed_at: new Date().toISOString() }).eq('id', registeredEnrollment.id).eq('student_id', user.id)
    return res.status(200).json({ saved: true })
  }
  if (req.method === 'GET') {
    const { data, error } = await db.from('guest_course_progress').select('completed_modules,responses,state').eq('enrollment_id', enrollment.id).maybeSingle()
    if (error) return jsonError(res, 500, 'Course progress could not be loaded.')
    return res.status(200).json({ progress: data || { completed_modules: [], responses: {}, state: {} } })
  }
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const parsed = progressInput.safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Course progress is invalid.')
  const durationDays = Number((enrollment.courses as Record<string, unknown> | undefined)?.duration_days || 1)
  const cohort = enrollment.workshop_cohorts as Record<string, any> | undefined
  const workshop = cohort?.school_workshops as Record<string, any> | undefined
  const activeDay = Math.max(1, Math.min(Number(workshop?.current_day) || 1, durationDays))
  const { data: modules, error: moduleError } = await db.from('modules').select('id,module_order,day_number,module_pages(id,title,page_order,page_type,content,is_required)').eq('course_id', enrollment.course_id).eq('publication_state', 'PUBLISHED').eq('module_pages.publication_state', 'PUBLISHED').order('module_order').order('page_order', { foreignTable: 'module_pages' })
  if (moduleError || !modules) return jsonError(res, 500, 'Published course structure could not be loaded.')
  const unlockedModules = modules.filter((module, index) => Number(module.day_number || (durationDays === 1 ? 1 : index < 5 ? 1 : index < 8 ? 2 : 3)) <= activeDay)
  if (parsed.data.completedModules.some((index) => index >= unlockedModules.length))
    return jsonError(res, 403, 'Progress cannot be recorded for a locked course day.')
  const { data: previousProgress } = await db.from('guest_course_progress').select('completed_modules').eq('enrollment_id', enrollment.id).maybeSingle()
  const legacyCompleted = previousProgress?.completed_modules || []
  const newlyCompleted = parsed.data.completedModules.filter(index => !legacyCompleted.includes(index))
  if (!await validateCompletedModules(db, enrollment.id, unlockedModules as any, newlyCompleted, parsed.data.responses, parsed.data.state, { guestStudentId: session?.guest_student_id as string })) return jsonError(res, 400, 'Complete each required activity before marking its module complete.')
  const completedModules = Array.from(new Set([...legacyCompleted, ...parsed.data.completedModules]))
  const { error } = await db.from('guest_course_progress').upsert({
    enrollment_id: enrollment.id,
    completed_modules: completedModules,
    responses: parsed.data.responses,
    state: parsed.data.state,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'enrollment_id' })
  if (error) return jsonError(res, 500, 'Course progress could not be saved.')

  const dayModuleRanges = durationDays === 1 ? [[0, 5]] : [[0, 4], [5, 7], [8, 12]]
  const completed = new Set(completedModules)
  for (let day = 1; day <= Math.min(activeDay, durationDays); day++) {
    const [start, end] = dayModuleRanges[day - 1] || []
    if (start !== undefined && Array.from({ length: end - start + 1 }, (_, offset) => start + offset).every((index) => completed.has(index))) {
      await db.from('guest_day_completions').upsert({ enrollment_id: enrollment.id, day_number: day }, { onConflict: 'enrollment_id,day_number' })
    }
  }
  return res.status(200).json({ saved: true })
}
