import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

export const config = { api: { bodyParser: false, responseLimit: false } }
const MAX_BYTES = 25 * 1024 * 1024
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') return jsonError(res, 405, 'Method not allowed.')
  const auth = await requireRole(req, res)
  if (!auth) return
  const contentType = String(req.headers['content-type'] || '').split(';')[0].toLowerCase()
  if (!['application/pdf', PPTX].includes(contentType)) return jsonError(res, 400, 'Upload a PDF or PowerPoint slide deck.')
  if (Number(req.headers['content-length'] || 0) > MAX_BYTES) return jsonError(res, 413, 'Slide deck must be under 25 MB.')
  const chunks: Buffer[] = []
  let total = 0
  for await (const part of req) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
    total += chunk.length
    if (total > MAX_BYTES) return jsonError(res, 413, 'Slide deck must be under 25 MB.')
    chunks.push(chunk)
  }
  const file = Buffer.concat(chunks)
  const isPdf = contentType === 'application/pdf'
  if (!file.length || (isPdf ? file.subarray(0, 5).toString() !== '%PDF-' : file.subarray(0, 2).toString() !== 'PK')) return jsonError(res, 400, 'The selected slide deck file is invalid.')
  const db = createAdminSupabaseClient()
  const bucket = 'course-materials'
  const extension = isPdf ? 'pdf' : 'pptx'
  const path = `${auth.user.id}/${crypto.randomUUID()}.${extension}`
  const upload = async () => db.storage.from(bucket).upload(path, file, { contentType, upsert: true })
  let { error } = await upload()
  if (error && (error.statusCode === '404' || error.message.toLowerCase().includes('bucket not found'))) {
    const { error: bucketError } = await db.storage.createBucket(bucket, { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: ['application/pdf', PPTX] })
    if (!bucketError || bucketError.message.toLowerCase().includes('already exists')) ({ error } = await upload())
  }
  if (error && /mime type|content-type|not allowed/i.test(error.message)) {
    const { error: policyError } = await db.storage.updateBucket(bucket, { allowedMimeTypes: ['application/pdf', PPTX], fileSizeLimit: MAX_BYTES })
    if (!policyError) ({ error } = await upload())
  }
  if (error) return jsonError(res, 503, 'Slide storage is unavailable. Please try again.')
  const { data: signed, error: signError } = await db.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 30)
  if (signError) return jsonError(res, 503, 'Slide uploaded, but its preview could not be prepared.')
  return res.status(201).json({ path, url: signed.signedUrl, type: extension })
}
