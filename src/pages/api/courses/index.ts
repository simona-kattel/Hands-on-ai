import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getUser, jsonError } from '@/lib/backend/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  try {
    const db = createAdminSupabaseClient()
    if (req.method === 'POST') {
      const { user } = await getUser(req, res)
      if (!user) return jsonError(res, 401, 'Sign in to rate a course.')
      const parsed = z.object({ courseId: z.string().uuid(), rating: z.number().int().min(1).max(5) }).safeParse(req.body)
      if (!parsed.success) return jsonError(res, 400, 'Choose a rating from 1 to 5 stars.')
      const { data: course } = await db.from('courses').select('id').eq('id', parsed.data.courseId).eq('is_active', true).eq('publication_state', 'PUBLISHED').maybeSingle()
      if (!course) return jsonError(res, 404, 'This course is not available for rating.')
      const { error: saveError } = await db.from('course_ratings').upsert({ course_id: course.id, user_id: user.id, rating: parsed.data.rating, updated_at: new Date().toISOString() }, { onConflict: 'course_id,user_id' })
      if (saveError) throw saveError
      const { data: ratings, error: ratingError } = await db.from('course_ratings').select('rating').eq('course_id', course.id)
      if (ratingError) throw ratingError
      const ratingCount = ratings?.length || 0
      const averageRating = ratingCount ? Number((ratings!.reduce((sum, row) => sum + Number(row.rating), 0) / ratingCount).toFixed(1)) : 0
      res.setHeader('Cache-Control', 'private, no-store')
      return res.status(200).json({ averageRating, ratingCount, myRating: parsed.data.rating })
    }
    if (req.method !== 'GET') return jsonError(res, 405, 'Method not allowed.')
    const { user } = await getUser(req, res)
    const { data, error } = await db.from('courses')
      .select('id,title,slug,description,duration_days,thumbnail_path,category,level,target_audience,price_npr,compare_at_price_npr,learning_outcomes,includes,prerequisites,available_online,available_physical')
      .eq('is_active', true).eq('publication_state', 'PUBLISHED').order('duration_days').order('title')
    if (error) throw error
    const courseIds = (data || []).map(item => item.id)
    const { data: ratingRows, error: ratingsError } = courseIds.length
      ? await db.from('course_ratings').select('course_id,user_id,rating').in('course_id', courseIds)
      : { data: [], error: null }
    if (ratingsError) throw ratingsError
    const ratingsByCourse = new Map<string, { count: number; total: number; mine: number | null }>()
    for (const row of ratingRows || []) {
      const summary = ratingsByCourse.get(row.course_id) || { count: 0, total: 0, mine: null }
      summary.count += 1
      summary.total += Number(row.rating)
      if (user?.id === row.user_id) summary.mine = Number(row.rating)
      ratingsByCourse.set(row.course_id, summary)
    }
    const courses = await Promise.all((data || []).map(async (item) => {
      const summary = ratingsByCourse.get(item.id)
      const thumbnailVersion = item.thumbnail_path ? String(item.thumbnail_path).split('/').pop() : ''
      const thumbnailUrl = item.thumbnail_path ? `/api/courses/${encodeURIComponent(item.id)}/thumbnail?v=${encodeURIComponent(thumbnailVersion)}` : null
      return { ...item, thumbnail_url: thumbnailUrl, average_rating: summary ? Number((summary.total / summary.count).toFixed(1)) : 0, rating_count: summary?.count || 0, my_rating: summary?.mine || null }
    }))
    res.setHeader('Cache-Control', 'private, no-store')
    return res.status(200).json({ courses })
  } catch (error) {
    console.error(error)
    return jsonError(res, 503, 'Courses are temporarily unavailable.')
  }
}
