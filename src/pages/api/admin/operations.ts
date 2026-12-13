import type { NextApiRequest, NextApiResponse } from 'next'
import { createHash, randomInt } from 'crypto'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'

const schoolInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(180),
  address: z.string().max(500).default(''),
  cityDistrict: z.string().max(120).default(''),
  contactName: z.string().max(120).optional(),
  contactPhone: z.string().max(40).optional(),
  contactEmail: z.string().email().max(254).optional().or(z.literal('')),
  internalNotes: z.string().max(5000).default(''),
})
const workshopInput = z.object({
  id: z.string().uuid().optional(),
  schoolId: z.string().uuid(),
  bookingId: z.string().uuid().nullable().optional(),
  courseId: z.string().uuid().nullable().optional(),
  workshopType: z.enum(['1-Day', '3-Day']),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  status: z.enum(['SCHEDULED', 'COMPLETED', 'CANCELLED']),
  studentCount: z.number().int().min(0).max(10000),
  schoolFeedback: z.string().max(5000).default(''),
  internalNotes: z.string().max(5000).default(''),
})
const paymentInput = z.object({
  id: z.string().uuid().optional(),
  schoolId: z.string().uuid().nullable().optional(),
  bookingId: z.string().uuid().nullable().optional(),
  enrollmentId: z.string().uuid().nullable().optional(),
  workshopId: z.string().uuid().nullable().optional(),
  courseType: z.enum(['1-Day', '3-Day']),
  amount: z.number().min(0).max(100000000),
  paymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  paymentMethod: z.string().max(80).default('MANUAL'),
  status: z.enum(['PENDING', 'PAID', 'PARTIALLY_PAID', 'REFUNDED', 'CANCELLED']),
  referenceNumber: z.string().max(180).optional(),
  internalNotes: z.string().max(5000).default(''),
})

function hashCode(code: string): string {
  return createHash('sha256').update(code.replace(/[\s-]/g, '').toUpperCase()).digest('hex')
}
function newCode(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
}

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const auth = await requireRole(req, res)
  if (!auth) return
  const db = createAdminSupabaseClient()
  const resource = String(req.query.resource || '')
  if (resource === 'payments' && auth.role !== 'SUPER_ADMIN')
    return jsonError(res, 403, 'Finance records are restricted to SUPER_ADMIN accounts.')
  if (req.method === 'GET') {
    const map: Record<string, string> = {
      schools: 'schools',
      workshops: 'school_workshops',
      payments: 'payments',
      codes: 'course_access_codes',
    }
    if (resource === 'codes') {
      const { data, error } = await db
        .from('course_access_codes')
        .select(
          'id,batch_id,course_id,day_number,code_hint,status,expires_at,redeemed_by,enrollment_id,redeemed_at,created_at,cohort_id,workshop_id,student_limit,redeemed_count,courses(title,duration_days),workshop_cohorts(cohort_code),school_workshops(id,school_id,status,scheduled_date,schools(name))'
        )
        .order('created_at', { ascending: false })
        .limit(500)
      if (error)
        return jsonError(res, 503, 'Course codes are unavailable. Apply the Phase 2 admin operations migration first.')
      return res.status(200).json({ records: data })
    }
    const table = map[resource]
    if (!table) return jsonError(res, 400, 'Choose schools, workshops, payments, or codes.')
    const selection = resource === 'workshops' ? '*,schools(name),courses(title,duration_days),workshop_cohorts(id,cohort_code)' : '*'
    const { data, error } = await db.from(table).select(selection).order('created_at', { ascending: false }).limit(500)
    if (error)
      return jsonError(res, 503, `${resource} are unavailable. Apply the Phase 2 admin operations migration first.`)
    return res.status(200).json({ records: data })
  }
  if (req.method === 'POST') {
    if (resource === 'workshop-day') {
      const parsed = z.object({ workshopId: z.string().uuid(), day: z.number().int().min(1).max(3) }).safeParse(req.body)
      if (!parsed.success) return jsonError(res, 400, 'Choose a valid workshop and course day.')
      const { data: workshop, error: loadError } = await db.from('school_workshops')
        .select('id,course_id,workshop_type,current_day,courses(duration_days)')
        .eq('id', parsed.data.workshopId).maybeSingle()
      if (loadError || !workshop) return jsonError(res, 404, 'Workshop could not be found.')
      const course = workshop.courses as unknown as { duration_days?: number } | null
      if (!course || parsed.data.day > Number(course.duration_days)) return jsonError(res, 400, 'That day is outside this workshop course.')
      if (parsed.data.day < Number(workshop.current_day || 1)) return jsonError(res, 400, 'Workshop day activation cannot move backwards.')
      const { data, error } = await db.from('school_workshops').update({ current_day: parsed.data.day, updated_at: new Date().toISOString() })
        .eq('id', parsed.data.workshopId).select('id,current_day').single()
      if (error) return jsonError(res, 503, 'Workshop day could not be activated. Apply the guest identity and teacher day migration first.')
      await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: 'WORKSHOP_DAY_ACTIVATED', record_type: 'school_workshops', record_id: workshop.id, metadata: { day: parsed.data.day } })
      return res.status(200).json({ workshop: data })
    }
    if (resource === 'codes') {
      const parsed = z
        .object({
          courseId: z.string().uuid(),
          workshopId: z.string().uuid(),
          count: z.number().int().min(1).max(10000).default(10000),
          expiresAt: z.string().datetime().nullable().optional(),
        })
        .safeParse(req.body)
      if (!parsed.success) return jsonError(res, 400, 'Select a valid course, workshop, and student count (1–10,000).')
      const { data: course, error: courseError } = await db
        .from('courses')
        .select('id,duration_days,available_physical')
        .eq('id', parsed.data.courseId)
        .eq('is_active', true)
        .eq('publication_state', 'PUBLISHED')
        .maybeSingle()
      if (courseError || !course || ![1, 3].includes(course.duration_days))
        return jsonError(res, 400, 'Choose an active, published 1-Day or 3-Day course supported by the student player.')
      if (course.available_physical === false) return jsonError(res, 400, 'This course is not available for physical classes.')
      const { data: cohort } = await db.from('workshop_cohorts').select('id,workshop_id').eq('workshop_id', parsed.data.workshopId).single()
      if (!cohort) return jsonError(res, 400, 'Choose a workshop with a valid cohort.')
      const { data: workshop } = await db.from('school_workshops').select('course_id,workshop_type,status').eq('id', cohort.workshop_id).single()
      if (!workshop || workshop.course_id !== course.id || workshop.workshop_type !== `${course.duration_days}-Day`) return jsonError(res, 400, 'Course must match the selected workshop duration.')
      if (workshop.status !== 'SCHEDULED') return jsonError(res, 400, 'Access codes can only be generated for ongoing workshops.')
      const batchId = crypto.randomUUID()
      const issued: Array<{ code: string; day: number; id: string }> = []
      for (let i = 0; i < parsed.data.count; i++) {
        const day = 1
        let inserted: { id: string } | null = null
        for (let attempt = 0; attempt < 12 && !inserted; attempt++) {
          const code = newCode()
          const { data, error } = await db
            .from('course_access_codes')
            .insert({
              batch_id: batchId,
              cohort_id: cohort.id,
              workshop_id: cohort.workshop_id,
              course_id: course.id,
              day_number: day,
              code_hash: hashCode(code),
              code_hint: code.slice(-4),
              expires_at: parsed.data.expiresAt || null,
              created_by: auth.user.id,
              student_limit: 1,
            })
            .select('id')
            .single()
          if (!error && data) {
            inserted = data
            issued.push({ code, day, id: data.id })
            continue
          }
          if (error?.code !== '23505') return jsonError(res, 503, 'Code generation failed. Check that the Phase 2 admin operations migration is applied.')
        }
        if (!inserted) return jsonError(res, 503, 'A unique access code could not be generated after repeated collisions. Retry generation.')
      }
      await db.from('admin_audit_log').insert({
        actor_id: auth.user.id,
        action: 'COURSE_ACCESS_CODES_GENERATED',
        record_type: 'course_access_codes',
        metadata: {
          batch_id: batchId,
          course_id: course.id,
          enrollment_count: parsed.data.count,
          code_count: issued.length,
          cohort_id: cohort.id,
        },
      })
      return res.status(201).json({ batchId, codes: issued })
    }
    if (resource === 'schools') {
      const p = schoolInput.safeParse(req.body)
      if (!p.success) return jsonError(res, 400, 'School details are invalid.')
      const { id, ...v } = p.data
      const values = {
        name: v.name,
        address: v.address,
        city_district: v.cityDistrict,
        contact_name: v.contactName || null,
        contact_phone: v.contactPhone || null,
        contact_email: v.contactEmail || null,
        internal_notes: v.internalNotes,
        updated_at: new Date().toISOString(),
      }
      const result = id
        ? await db.from('schools').update(values).eq('id', id).select().single()
        : await db.from('schools').insert(values).select().single()
      if (result.error) return jsonError(res, 400, 'School could not be saved.')
      await db.from('admin_audit_log').insert({
        actor_id: auth.user.id,
        action: id ? 'SCHOOL_UPDATED' : 'SCHOOL_CREATED',
        record_type: 'schools',
        record_id: result.data.id,
      })
      return res.status(200).json({ record: result.data })
    }
    if (resource === 'workshops') {
      const p = workshopInput.safeParse(req.body)
      if (!p.success) return jsonError(res, 400, 'Workshop details are invalid.')
      const v = p.data
      if (!v.id) {
        if (!v.courseId) return jsonError(res, 400, 'Choose a course for the workshop.')
        const { data: course } = await db.from('courses').select('available_physical').eq('id', v.courseId).maybeSingle()
        if (!course || course.available_physical === false) return jsonError(res, 400, 'Choose a course that is available for physical classes.')
        const { data: created, error } = await db.rpc('create_workshop_cohort', { p_school_id: v.schoolId, p_course_id: v.courseId, p_date: v.scheduledDate || null, p_actor: auth.user.id })
        if (error || !created) return jsonError(res, 400, 'Workshop could not be created with a unique cohort.')
        const { data: record } = await db.from('school_workshops').select('*').eq('id', created.workshop_id).single()
        await db.from('admin_audit_log').insert({ actor_id: auth.user.id, action: 'WORKSHOP_COHORT_CREATED', record_type: 'school_workshops', record_id: created.workshop_id, metadata: { cohort_id: created.cohort_id, cohort_code: created.cohort_code } })
        return res.status(201).json({ record, cohort: created })
      }
      const values = {
        school_id: v.schoolId,
        booking_id: v.bookingId || null,
        course_id: v.courseId || null,
        workshop_type: v.workshopType,
        scheduled_date: v.scheduledDate || null,
        status: v.status,
        student_count: v.studentCount,
        school_feedback: v.schoolFeedback,
        internal_notes: v.internalNotes,
        updated_at: new Date().toISOString(),
      }
      const result = v.id
        ? await db.from('school_workshops').update(values).eq('id', v.id).select().single()
        : await db
            .from('school_workshops')
            .insert({ ...values, created_by: auth.user.id })
            .select()
            .single()
      if (result.error) return jsonError(res, 400, 'Workshop could not be saved.')
      if (v.status === 'COMPLETED') {
        const { error: codeError } = await db.from('course_access_codes').update({ status: 'REVOKED' })
          .eq('workshop_id', result.data.id).eq('status', 'UNUSED')
        if (codeError) return jsonError(res, 503, 'Workshop was completed, but unused access codes could not be deactivated.')
      }
      if (v.bookingId && v.status === 'COMPLETED')
        await db
          .from('booking_requests')
          .update({ status: 'COMPLETED', updated_at: new Date().toISOString() })
          .eq('id', v.bookingId)
      await db.from('admin_audit_log').insert({
        actor_id: auth.user.id,
        action: v.id ? 'WORKSHOP_UPDATED' : 'WORKSHOP_CREATED',
        record_type: 'school_workshops',
        record_id: result.data.id,
      })
      return res.status(200).json({ record: result.data })
    }
    if (resource === 'payments') {
      const p = paymentInput.safeParse(req.body)
      if (!p.success) return jsonError(res, 400, 'Payment details are invalid.')
      const v = p.data
      if (!v.schoolId) return jsonError(res, 400, 'Select a school for this payment record.')
      const values = {
        school_id: v.schoolId || null,
        booking_id: v.bookingId || null,
        enrollment_id: v.enrollmentId || null,
        workshop_id: v.workshopId || null,
        course_type: v.courseType,
        amount: v.amount,
        payment_date: v.paymentDate || null,
        payment_method: v.paymentMethod,
        status: v.status,
        reference_number: v.referenceNumber || null,
        internal_notes: v.internalNotes,
      }
      const result = v.id
        ? await db.from('payments').update(values).eq('id', v.id).select().single()
        : await db
            .from('payments')
            .insert({ ...values, created_by: auth.user.id })
            .select()
            .single()
      if (result.error) return jsonError(res, 400, 'Payment could not be saved.')
      await db.from('admin_notifications').insert({
        event_type: 'payment_recorded',
        title: 'Payment recorded',
        message: `A ${v.status.toLowerCase()} ${v.courseType} payment record was saved.`,
        related_record_id: result.data.id,
      })
      await db.from('admin_audit_log').insert({
        actor_id: auth.user.id,
        action: v.id ? 'PAYMENT_UPDATED' : 'PAYMENT_RECORDED',
        record_type: 'payments',
        record_id: result.data.id,
        metadata: { status: v.status },
      })
      return res.status(200).json({ record: result.data })
    }
    return jsonError(res, 400, 'Choose schools, workshops, payments, or codes.')
  }
  if (req.method === 'PATCH' && resource === 'codes') {
    const p = z
      .object({
        id: z.string().uuid(),
        action: z.enum(['revoke', 'expire']),
        expiresAt: z.string().datetime().nullable().optional(),
      })
      .safeParse(req.body)
    if (!p.success) return jsonError(res, 400, 'Code update is invalid.')
    const update = p.data.action === 'revoke' ? { status: 'REVOKED' } : { expires_at: p.data.expiresAt || null }
    const { error } = await db.from('course_access_codes').update(update).eq('id', p.data.id).eq('status', 'UNUSED')
    if (error) return jsonError(res, 400, 'Code could not be updated.')
    await db.from('admin_audit_log').insert({
      actor_id: auth.user.id,
      action: `COURSE_ACCESS_CODE_${p.data.action.toUpperCase()}`,
      record_type: 'course_access_codes',
      record_id: p.data.id,
    })
    return res.status(200).json({ updated: true })
  }
  return jsonError(res, 405, 'Method not allowed.')
}

export async function redeemCodeForStudent(
  studentId: string,
  rawCode: string,
  email: string,
  phone: string
): Promise<{ enrollmentId: string; courseId: string; dayNumber: number; cohortId: string }> {
  const { data, error } = await createAdminSupabaseClient().rpc('redeem_course_access_code', {
    p_student_id: studentId,
    p_code_hash: hashCode(rawCode),
    p_email: email,
    p_phone: phone,
  })
  if (error) throw new Error(error.message)
  return { enrollmentId: data.enrollment_id, courseId: data.course_id, dayNumber: data.day_number, cohortId: data.cohort_id }
}
