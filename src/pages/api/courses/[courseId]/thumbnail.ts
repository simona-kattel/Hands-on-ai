import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError } from '@/lib/backend/http'

const contentTypes: Record<string, string> = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
  const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : ''
  try {
    const db = createAdminSupabaseClient()
    const { data: course, error } = await db.from('courses').select('thumbnail_path').eq('id', courseId).eq('is_active', true).eq('publication_state', 'PUBLISHED').maybeSingle()
    if (error || !course?.thumbnail_path) return jsonError(res, 404, 'Course thumbnail not found.')
    const { data: image, error: imageError } = await db.storage.from('course-assets').download(course.thumbnail_path)
    if (imageError || !image) return jsonError(res, 404, 'Course thumbnail not found.')
    const extension = String(course.thumbnail_path).split('.').pop()?.toLowerCase() || ''
    const buffer = Buffer.from(await image.arrayBuffer())
    res.setHeader('Content-Type', image.type || contentTypes[extension] || 'application/octet-stream')
    res.setHeader('Content-Length', String(buffer.length))
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800')
    return res.status(200).send(buffer)
  } catch {
    return jsonError(res, 503, 'Course thumbnail is temporarily unavailable.')
  }
}
