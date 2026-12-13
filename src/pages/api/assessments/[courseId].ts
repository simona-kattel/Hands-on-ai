import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const db = createAdminSupabaseClient()
  const [{ data: enrollment }, { data: course }] = await Promise.all([
    db.from('enrollments').select('id,enrollment_type,assessment_unlocked').eq('student_id', user.id).eq('course_id', req.query.courseId).in('enrollment_status', ['ACTIVE', 'COMPLETED']).maybeSingle(),
    db.from('courses').select('assessment_config').eq('id', req.query.courseId).maybeSingle(),
  ])
  if (!enrollment) return jsonError(res, 403, 'Enroll in this course to take its assessment.')
  if (enrollment.enrollment_type === 'ONLINE' && !enrollment.assessment_unlocked) return jsonError(res, 403, 'The course assessment is locked until your administrator unlocks it.')
  if (req.method === 'GET') {
    const { data, error } = await db.from('quiz_questions').select('id,question_text,options,question_order').eq('course_id', req.query.courseId).is('module_id', null).eq('is_active', true).order('question_order')
    if (error) return jsonError(res, 500, 'Assessment could not be loaded.')
    return res.status(200).json({ questions: data })
  }
  if (req.method === 'POST') {
    const parsed = z.object({ answers: z.array(z.object({ questionId: z.string().uuid(), selectedAnswer: z.number().int().min(0).max(3) })).min(1).max(200) }).safeParse(req.body)
    if (!parsed.success) return jsonError(res, 400, 'Answer data is invalid.')
    const { data: questions, error } = await db.from('quiz_questions').select('id,correct_answer,explanation').eq('course_id', req.query.courseId).is('module_id', null).eq('is_active', true).in('id', parsed.data.answers.map(a => a.questionId))
    if (error || !questions?.length || questions.length !== parsed.data.answers.length) return jsonError(res, 400, 'Assessment answers do not match the active questions.')
    const answerMap = new Map(parsed.data.answers.map(a => [a.questionId, a.selectedAnswer]))
    const correct = questions.filter(q => answerMap.get(q.id) === q.correct_answer).length
    const score = Math.round(correct / questions.length * 10000) / 100
    const passing = Number((course?.assessment_config as Record<string, unknown> | undefined)?.passingPercentage || 60)
    const passed = score >= passing
    const { data: attempt, error: attemptError } = await db.from('quiz_attempts').insert({ student_id: user.id, enrollment_id: enrollment.id, course_id: req.query.courseId, total_questions: questions.length, correct_answers: correct, score_percentage: score, passed }).select().single()
    if (attemptError) return jsonError(res, 500, 'Assessment result could not be saved.')
    const { error: answersError } = await db.from('quiz_answers').insert(questions.map(q => ({ attempt_id: attempt.id, question_id: q.id, selected_answer: answerMap.get(q.id), is_correct: answerMap.get(q.id) === q.correct_answer })))
    if (answersError) return jsonError(res, 500, 'Assessment answers could not be saved.')
    if (passed) await db.from('enrollments').update({ enrollment_status: 'COMPLETED', completed_at: new Date().toISOString() }).eq('id', enrollment.id)
    await db.from('admin_notifications').insert({ event_type: passed ? 'assessment_passed' : 'assessment_failed', title: passed ? 'Student passed assessment' : 'Student did not pass assessment', message: `Assessment score: ${score}%.`, related_record_id: attempt.id })
    return res.status(201).json({ result: { id: attempt.id, enrollmentId: enrollment.id, totalQuestions: questions.length, correctAnswers: correct, scorePercentage: score, passed, submittedAt: attempt.submitted_at } })
  }
  if (req.method === 'PUT') {
    const { data, error } = await db.from('quiz_attempts').select('*').eq('student_id', user.id).eq('course_id', req.query.courseId).order('submitted_at', { ascending: false })
    if (error) return jsonError(res, 500, 'Assessment results could not be loaded.')
    return res.status(200).json({ attempts: data })
  }
  return jsonError(res, 405, 'Method not allowed.')
}
