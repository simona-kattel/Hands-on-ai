import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

export const config = { api: { bodyParser: false, responseLimit: false } }
const MAX_BYTES = 10 * 1024 * 1024
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const auth = await requireRole(req, res)
  if (!auth) return
  const contentType = String(req.headers['content-type'] || '').toLowerCase()
  if (!TYPES[contentType]) return jsonError(res, 400, 'Choose a JPG, PNG, or WebP thumbnail.')
  const declaredSize = Number(req.headers['content-length'] || 0)
  if (declaredSize > MAX_BYTES) return jsonError(res, 413, 'Thumbnail must be under 10 MB.')
  const chunks: Buffer[] = []
  let total = 0
  for await (const part of req) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
    total += chunk.length
    if (total > MAX_BYTES) return jsonError(res, 413, 'Thumbnail must be under 10 MB.')
    chunks.push(chunk)
  }
  if (!total) return jsonError(res, 400, 'The selected thumbnail is empty.')

  const db = createAdminSupabaseClient()
  const path = `${auth.user.id}/${crypto.randomUUID()}.${TYPES[contentType]}`
  const upload = async () => db.storage.from('course-assets').upload(path, Buffer.concat(chunks), { contentType, upsert: true })
  let { error } = await upload()
  if (error && (error.statusCode === '404' || error.message.toLowerCase().includes('bucket not found'))) {
    const { error: bucketError } = await db.storage.createBucket('course-assets', { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: Object.keys(TYPES) })
    if (!bucketError || bucketError.message.toLowerCase().includes('already exists')) ({ error } = await upload())
  }
  if (error) {
    console.error('Course thumbnail upload failed:', error)
    return jsonError(res, 503, 'Thumbnail storage is unavailable. Please try again.')
  }
  const { data: signed, error: signError } = await db.storage.from('course-assets').createSignedUrl(path, 60 * 60)
  if (signError) return jsonError(res, 503, 'Thumbnail uploaded, but its preview could not be prepared.')
  return res.status(201).json({ path, url: signed.signedUrl })
}
