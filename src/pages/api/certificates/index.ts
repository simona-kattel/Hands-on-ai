import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to view certificates.')
  const db = createAdminSupabaseClient()
  const { data, error } = await db.from('certificates')
    .select('id,enrollment_id,course_id,certificate_number,student_name,score_percentage,issued_at,certificate_file_path,courses(title)')
    .eq('student_id', user.id)
    .order('issued_at', { ascending: false })
  if (error) return jsonError(res, 500, 'Certificates could not be loaded.')
  const certificates = await Promise.all((data || []).map(async (certificate) => {
    const { data: signed } = certificate.certificate_file_path
      ? await db.storage.from('certificates').createSignedUrl(certificate.certificate_file_path, 60 * 60, { download: `${certificate.certificate_number}.pdf` })
      : { data: null }
    const course = Array.isArray(certificate.courses) ? certificate.courses[0] : certificate.courses
    return { ...certificate, course_title: course?.title || 'Course certificate', file_url: signed?.signedUrl || null }
  }))
  return res.status(200).json({ certificates })
}
