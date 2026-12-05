import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'
import { buildCertificatePdf } from '@/lib/backend/certificate-pdf'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST' && req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const db = createAdminSupabaseClient()
  const { data: enrollment } = await db.from('enrollments').select('id,student_id,course_id,enrollment_status').eq('id', req.query.enrollmentId).eq('student_id', user.id).eq('enrollment_status', 'COMPLETED').maybeSingle()
  if (!enrollment) return jsonError(res, 403, 'Certificate eligibility could not be verified.')
  const [{ data: profile }, { data: course }, { data: attempts }] = await Promise.all([
    db.from('profiles').select('full_name').eq('id', user.id).single(),
    db.from('courses').select('title,assessment_config').eq('id', enrollment.course_id).single(),
    db.from('quiz_attempts').select('score_percentage,passed').eq('enrollment_id', enrollment.id).eq('passed', true).order('submitted_at', { ascending: false }).limit(1),
  ])
  const passing = Number((course?.assessment_config as Record<string, unknown> | undefined)?.passingPercentage || 60)
  const attempt = attempts?.[0]
  if (!profile || !course) return jsonError(res, 500, 'Certificate profile could not be loaded.')
  if (!attempt?.passed || attempt.score_percentage < passing) return jsonError(res, 403, `A passing assessment score of ${passing}% is required.`)
  let { data: certificate } = await db.from('certificates').select('*').eq('enrollment_id', enrollment.id).maybeSingle()
  if (req.method === 'GET' && !certificate) return jsonError(res, 404, 'Certificate has not been issued.')
  if (req.method === 'POST' && !certificate) {
    const number = `HOAI-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const { data, error } = await db.from('certificates').insert({ student_id: user.id, enrollment_id: enrollment.id, course_id: enrollment.course_id, certificate_number: number, student_name: profile.full_name, score_percentage: attempt.score_percentage }).select().single()
    if (error || !data) {
      const { data: existing } = await db.from('certificates').select('*').eq('enrollment_id', enrollment.id).maybeSingle()
      if (!existing) return jsonError(res, 500, 'Certificate record could not be created.')
      certificate = existing
    } else certificate = data
  }
  if (certificate && !certificate.certificate_file_path) {
    const pdf = await buildCertificatePdf({ studentName: profile.full_name, courseName: course.title, issuedAt: new Date(certificate.issued_at), certificateNumber: certificate.certificate_number })
    const filePath = `${user.id}/${certificate.id}.pdf`
    const { error: uploadError } = await db.storage.from('certificates').upload(filePath, pdf, { contentType: 'application/pdf', upsert: true })
    if (uploadError) return jsonError(res, 503, 'Certificate was recorded but its PDF could not be stored.')
    const { error: pathError } = await db.from('certificates').update({ certificate_file_path: filePath }).eq('id', certificate.id)
    if (pathError) return jsonError(res, 503, 'Certificate was created but its download could not be activated.')
    certificate.certificate_file_path = filePath
  }
  if (!certificate?.certificate_file_path) return jsonError(res, 503, 'Certificate PDF has not been stored.')
  const { data: signed, error } = await db.storage.from('certificates').createSignedUrl(certificate.certificate_file_path, 60, { download: `${certificate.certificate_number}.pdf` })
  if (error || !signed) return jsonError(res, 503, 'Certificate download is unavailable.')
  return res.status(200).json({ certificate, url: signed.signedUrl })
}
