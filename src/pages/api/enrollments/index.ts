import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { user } = await getUser(req, res)
  if (!user) return jsonError(res, 401, 'Sign in to continue.')
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const { data, error } = await db.from('enrollments').select('id,course_id,enrollment_status,enrolled_at,completed_at,courses(id,title,slug,duration_days)').eq('student_id', user.id).order('enrolled_at', { ascending: false })
    if (error) return jsonError(res, 500, 'Enrollments could not be loaded.')
    return res.status(200).json({ enrollments: data })
  }
  if (req.method === 'POST') {
    return jsonError(res, 403, 'Enrollments are created only when a valid workshop access code is redeemed.')
  }
  return jsonError(res, 405, 'Method not allowed.')
}
