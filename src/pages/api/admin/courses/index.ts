import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

const course = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(180),
  slug: z.string().regex(/^[a-z0-9-]+$/).max(180),
  description: z.string().max(10000),
  durationDays: z.union([z.literal(1), z.literal(3)]),
  isActive: z.boolean(),
  publicationState: z.enum(['DRAFT', 'PUBLISHED']),
  availableOnline: z.boolean().default(true),
  availablePhysical: z.boolean().default(true),
  thumbnailPath: z.string().max(500).nullable(),
  category: z.string().trim().min(1).max(80),
  level: z.string().trim().min(1).max(60),
  targetAudience: z.string().trim().min(1).max(120),
  priceNpr: z.number().int().nonnegative().nullable(),
  compareAtPriceNpr: z.number().int().nonnegative().nullable(),
  onlineClassUrl: z.string().url().refine(value => ['https:', 'http:'].includes(new URL(value).protocol), 'Online class link must use HTTP or HTTPS.').nullable(),
  paymentQrPath: z.string().max(500).nullable(),
  termsAndConditions: z.string().max(10000),
  learningOutcomes: z.array(z.string().trim().min(1).max(240)).max(12),
  includes: z.array(z.string().trim().min(1).max(240)).max(12),
  prerequisites: z.string().max(2000),
})

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (!['GET', 'POST', 'PUT'].includes(req.method || '')) return jsonError(res, 405, 'Method not allowed.')
  const auth = await requireRole(req, res)
  if (!auth) return
  const db = createAdminSupabaseClient()

  if (req.method === 'GET') {
    const { data, error } = await db.from('courses').select('*').order('duration_days').order('title')
    if (error) return jsonError(res, 500, 'Courses could not be loaded.')
    const courses = await Promise.all((data || []).map(async (item) => {
      const [{ data: image }, { data: qr }] = await Promise.all([
        item.thumbnail_path ? db.storage.from('course-assets').createSignedUrl(item.thumbnail_path, 60 * 60) : Promise.resolve({ data: null }),
        item.payment_qr_path ? db.storage.from('course-assets').createSignedUrl(item.payment_qr_path, 60 * 60) : Promise.resolve({ data: null }),
      ])
      return { ...item, thumbnail_url: image?.signedUrl || null, payment_qr_url: qr?.signedUrl || null }
    }))
    return res.status(200).json({ courses })
  }

  const parsed = course.safeParse(req.body)
  if (!parsed.success) return jsonError(res, 400, 'Course details are invalid. Check the required fields and try again.')
  const item = parsed.data
  const values = {
    title: item.title,
    slug: item.slug,
    description: item.description,
    duration_days: item.durationDays,
    is_active: item.isActive,
    publication_state: item.publicationState,
    available_online: item.availableOnline,
    available_physical: item.availablePhysical,
    thumbnail_path: item.thumbnailPath,
    category: item.category,
    level: item.level,
    target_audience: item.targetAudience,
    price_npr: item.priceNpr,
    compare_at_price_npr: item.compareAtPriceNpr,
    online_class_url: item.onlineClassUrl,
    payment_qr_path: item.paymentQrPath,
    online_terms: item.termsAndConditions,
    learning_outcomes: item.learningOutcomes,
    includes: item.includes,
    prerequisites: item.prerequisites,
    updated_at: new Date().toISOString(),
  }
  const result = item.id
    ? await db.from('courses').update(values).eq('id', item.id).select().single()
    : await db.from('courses').insert(values).select().single()
  if (result.error) return jsonError(res, 400, 'Course could not be saved. Check that its URL slug is unique.')
  await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: item.id ? 'COURSE_UPDATED' : 'COURSE_CREATED', record_type: 'courses', record_id: result.data.id })
  return res.status(200).json({ course: result.data })
}
