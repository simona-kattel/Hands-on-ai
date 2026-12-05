import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { getUser, jsonError } from '@/lib/backend/http'

const input = z.object({ courseId: z.string().uuid().optional(), answers: z.array(z.object({ questionId: z.string().uuid(), selectedAnswer: z.number().int().min(0).max(3) })).min(1).max(100) })

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Assessment answers are invalid.')
  const db = createAdminSupabaseClient()
  const session = await getGuestEnrollment(req)
  const guestEnrollment = session?.enrollments as Record<string, any> | undefined
  let enrollmentId: string
  let courseId: string
  let studentId: string | null = null
  if (guestEnrollment && ['ACTIVE', 'COMPLETED'].includes(guestEnrollment.enrollment_status)) {
    enrollmentId = guestEnrollment.id
    courseId = guestEnrollment.course_id
  } else {
    const { user } = await getUser(req, res)
    if (!user) return jsonError(res, 401, 'Your course session has expired. Sign in again.')
    const requestedCourse = parsed.data.courseId || (typeof req.query.courseId === 'string' ? req.query.courseId : '')
    let query = db.from('enrollments').select('id,course_id,enrollment_status').eq('student_id', user.id).in('enrollment_status', ['ACTIVE', 'COMPLETED']).order('enrolled_at', { ascending: false }).limit(1)
    if (requestedCourse) query = db.from('enrollments').select('id,course_id,enrollment_status').eq('student_id', user.id).eq('course_id', requestedCourse).in('enrollment_status', ['ACTIVE', 'COMPLETED']).limit(1)
    const { data: rows } = await query
    const registered = rows?.[0]
    if (!registered) return jsonError(res, 403, 'Enroll in this course to take its assessment.')
    enrollmentId = registered.id
    courseId = registered.course_id
    studentId = user.id
  }
  if (parsed.data.courseId && parsed.data.courseId !== courseId) return jsonError(res, 403, 'The assessment does not belong to your enrolled course.')
  const { data: questions, error } = await db.from('quiz_questions').select('id,question_text,options,correct_answer,explanation,question_order').eq('course_id', courseId).is('module_id', null).eq('is_active', true).order('question_order')
  if (error || !questions?.length) return jsonError(res, 503, 'The published assessment is unavailable.')
  const answers = parsed.data.answers
  if (answers.length !== questions.length || new Set(answers.map(a => a.questionId)).size !== questions.length) return jsonError(res, 400, 'Answer every assessment question once before submitting.')
  const selected = new Map(answers.map(a => [a.questionId, a.selectedAnswer]))
  if (questions.some(q => !selected.has(q.id))) return jsonError(res, 400, 'Assessment answers do not match the published questions.')
  const correct = questions.filter(q => selected.get(q.id) === q.correct_answer).length
  const score = Math.round(correct / questions.length * 10000) / 100
  const { data: course } = await db.from('courses').select('assessment_config').eq('id', courseId).single()
  const passing = Number((course?.assessment_config as Record<string, unknown> | undefined)?.passingPercentage || 60)
  const passed = score >= passing
  const { data: previousPass, error: previousPassError } = await db.from('quiz_attempts').select('id').eq('enrollment_id', enrollmentId).eq('passed', true).limit(1).maybeSingle()
  if (previousPassError) return jsonError(res, 500, 'Assessment eligibility could not be checked.')
  if (previousPass) return jsonError(res, 409, 'You have already passed this assessment.')
  const { data: attempt, error: attemptError } = await db.from('quiz_attempts').insert({ student_id: studentId, enrollment_id: enrollmentId, course_id: courseId, total_questions: questions.length, correct_answers: correct, score_percentage: score, passed }).select('id,submitted_at').single()
  if (attemptError || !attempt) return jsonError(res, 500, 'Assessment result could not be saved.')
  const { error: answerError } = await db.from('quiz_answers').insert(questions.map(q => ({ attempt_id: attempt.id, question_id: q.id, selected_answer: selected.get(q.id), is_correct: selected.get(q.id) === q.correct_answer })))
  if (answerError) return jsonError(res, 500, 'Assessment answers could not be saved.')
  const review = questions.map(q => ({ id: q.id, question: q.question_text, options: q.options, selectedAnswer: selected.get(q.id), correctAnswer: q.correct_answer, explanation: q.explanation }))
  return res.status(201).json({ result: { id: attempt.id, scorePercentage: score, correctAnswers: correct, totalQuestions: questions.length, passed, passingPercentage: passing, submittedAt: attempt.submitted_at, review } })
}
