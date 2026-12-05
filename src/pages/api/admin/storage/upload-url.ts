import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError, requireRole } from '@/lib/backend/http'

const input = z.object({ fileName: z.string().min(1).max(200), contentType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'video/mp4', 'text/plain']), size: z.number().int().positive().max(10485760), bucket: z.enum(['student-submissions', 'certificates', 'course-assets']), groupId: z.string().uuid().optional() })
export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'File must be a supported type under 10 MB.')
  let ownerId: string
  if (parsed.data.bucket === 'student-submissions') {
    const { user } = await getUser(req, res)
    if (!user) return jsonError(res, 401, 'Sign in to continue.')
    if (!parsed.data.groupId) return jsonError(res, 400, 'Choose a group for this submission file.')
    const { data: member } = await createAdminSupabaseClient().from('group_members').select('id').eq('group_id', parsed.data.groupId).eq('student_id', user.id).maybeSingle()
    if (!member) return jsonError(res, 403, 'You must be a member of the selected group.')
    ownerId = user.id
  } else {
    const auth = await requireRole(req, res)
    if (!auth) return
    ownerId = auth.user.id
  }
  const fileName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = parsed.data.bucket === 'student-submissions'
    ? `${ownerId}/${parsed.data.groupId}/${crypto.randomUUID()}-${fileName}`
    : `${ownerId}/${crypto.randomUUID()}-${fileName}`
  const { data, error } = await createAdminSupabaseClient().storage.from(parsed.data.bucket).createSignedUploadUrl(path)
  if (error) return jsonError(res, 503, 'Upload could not be prepared.')
  return res.status(200).json({ path, token: data.token })
}
