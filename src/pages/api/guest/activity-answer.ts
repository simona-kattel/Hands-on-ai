import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { getUser, jsonError } from '@/lib/backend/http'

const input = z.object({ pageId: z.string().uuid(), selectedAnswer: z.number().int().min(0).max(3).optional(), answers: z.array(z.string().max(500)).max(20).optional() })

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Activity answer is invalid.')
  const db = createAdminSupabaseClient()
  const session = await getGuestEnrollment(req)
  const enrollment = session?.enrollments as Record<string, any> | undefined
  let courseId = enrollment?.course_id as string | undefined
  if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.enrollment_status)) {
    const { user } = await getUser(req, res)
    if (!user) return jsonError(res, 401, 'Your course session has expired.')
    const { data: pageCourse } = await db.from('module_pages').select('modules!inner(course_id)').eq('id', parsed.data.pageId).maybeSingle()
    const pageModule = pageCourse?.modules as Record<string, any> | undefined
    const { data: registered } = await db.from('enrollments').select('id').eq('student_id', user.id).eq('course_id', pageModule?.course_id || '').in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle()
    if (!registered) return jsonError(res, 403, 'This activity is outside your enrolled course.')
    courseId = pageModule?.course_id
  }
  const { data: page, error } = await db.from('module_pages').select('id,page_type,content,modules!inner(course_id,publication_state)').eq('id', parsed.data.pageId).eq('publication_state', 'PUBLISHED').eq('modules.course_id', courseId || '').eq('modules.publication_state', 'PUBLISHED').maybeSingle()
  if (error || !page || !['MCQ', 'IMAGE_SELECTION', 'FILL_BLANKS'].includes(page.page_type)) return jsonError(res, 404, 'This published activity is unavailable.')
  const content = page.content as Record<string, any>
  if (page.page_type === 'FILL_BLANKS') {
    const expected = content.correctAnswers
    const submitted = parsed.data.answers
    if (!Array.isArray(expected) || !expected.length || !submitted || submitted.length !== expected.length) return jsonError(res, 422, 'This fill-in-the-blanks activity is not configured correctly.')
    const normalize = (value: unknown): string => String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ')
    const correct = expected.every((answer: unknown, index: number) => normalize(answer) === normalize(submitted[index]))
    return res.status(200).json({ correct, explanation: String(content.explanation || '') })
  }
  if (parsed.data.selectedAnswer === undefined) return jsonError(res, 400, 'Choose an answer first.')
  const options = page.page_type === 'IMAGE_SELECTION' ? content.images : content.options
  const correctAnswer = Number(content.correctAnswer)
  if (!Array.isArray(options) || !Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer >= options.length || parsed.data.selectedAnswer >= options.length) return jsonError(res, 422, 'This activity is not configured correctly.')
  return res.status(200).json({ correct: parsed.data.selectedAnswer === correctAnswer, correctAnswer, explanation: String(content.explanation || '') })
}
