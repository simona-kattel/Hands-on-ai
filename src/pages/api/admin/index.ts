import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { jsonError, requireRole } from '@/lib/backend/http'
const tables: Record<string, string> = {
  students: 'profiles',
  enrollments: 'enrollments',
  bookings: 'booking_requests',
  feedback: 'feedback',
  questions: 'student_questions',
  notifications: 'admin_notifications',
  submissions: 'group_submissions',
  schools: 'schools',
  workshops: 'school_workshops',
  payments: 'payments',
}
export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const auth = await requireRole(req, res)
  if (!auth) return
  if (req.query.resource === 'payments' && auth.role !== 'SUPER_ADMIN')
    return jsonError(res, 403, 'Finance records are restricted to SUPER_ADMIN accounts.')
  const db = createAdminSupabaseClient()
  if (req.method === 'GET') {
    const resource = String(req.query.resource || '')
    if (resource === 'analytics') {
      const { data, error } = await db.rpc('get_admin_analytics', { p_admin_user_id: auth.user.id })
      if (error) return jsonError(res, 500, 'Analytics are unavailable.')
      return res.status(200).json({ analytics: data })
    }
    if (resource === 'course-analytics') {
      const { data, error } = await db
        .from('courses')
        .select(
          'id,title,duration_days,enrollments(id,enrollment_status),modules(id,module_order,student_module_progress(id,is_completed)),quiz_attempts(score_percentage,passed)'
        )
        .order('duration_days')
      if (error) return jsonError(res, 500, 'Course analytics are unavailable.')
      return res.status(200).json({ courses: data })
    }
    if (resource === 'certificates') {
      const { data, error } = await db
        .from('certificates')
        .select(
          'id,student_id,guest_student_id,course_id,certificate_number,student_name,score_percentage,issued_at,certificate_file_path,student:profiles(full_name,email),guest_student:guest_students(full_name,email),courses(title)'
        )
        .order('issued_at', { ascending: false })
        .limit(200)
      if (error) return jsonError(res, 500, 'Certificates could not be loaded.')
      const records = await Promise.all((data || []).map(async (certificate) => {
        const { data: signed } = certificate.certificate_file_path
          ? await db.storage.from('certificates').createSignedUrl(certificate.certificate_file_path, 60 * 60, { download: `${certificate.certificate_number}.pdf` })
          : { data: null }
        const profile = Array.isArray(certificate.student) ? certificate.student[0] : certificate.student
        const guest = Array.isArray(certificate.guest_student) ? certificate.guest_student[0] : certificate.guest_student
        const course = Array.isArray(certificate.courses) ? certificate.courses[0] : certificate.courses
        return {
          ...certificate,
          student_name: profile?.full_name || guest?.full_name || certificate.student_name,
          student_email: profile?.email || guest?.email || '—',
          course_title: course?.title || '—',
          file_url: signed?.signedUrl || null,
        }
      }))
      return res.status(200).json({ records })
    }
    const table = tables[resource]
    if (!table) return jsonError(res, 400, 'Choose a supported admin resource.')
    let query = db.from(table).select('*').order('created_at', { ascending: false }).limit(200)
    if (resource === 'notifications' && req.query.unread === 'true') query = query.eq('is_read', false)
    const { data, error } = await query
    if (error) return jsonError(res, 500, 'Records could not be loaded.')
    if (resource === 'submissions') {
      const rows = data || []
      const groupIds = Array.from(new Set(rows.map((row) => row.group_id).filter(Boolean)))
      const enrollmentIds = Array.from(new Set(rows.map((row) => row.enrollment_id).filter(Boolean)))
      const [{ data: groups }, { data: enrollments }] = await Promise.all([
        groupIds.length ? db.from('course_groups').select('id,group_name,enrollment_id').in('id', groupIds) : Promise.resolve({ data: [] as any[] }),
        enrollmentIds.length ? db.from('enrollments').select('id,student_id,course_id,courses(title)').in('id', enrollmentIds) : Promise.resolve({ data: [] as any[] }),
      ])
      const studentIds = Array.from(new Set((enrollments || []).map((item) => item.student_id).filter(Boolean)))
      const guestIds = Array.from(new Set(rows.map((item) => item.submitted_by_guest_id).filter(Boolean)))
      const [{ data: profiles }, { data: guests }] = await Promise.all([
        studentIds.length ? db.from('profiles').select('id,full_name,email').in('id', studentIds) : Promise.resolve({ data: [] as any[] }),
        guestIds.length ? db.from('guest_students').select('id,full_name,email').in('id', guestIds) : Promise.resolve({ data: [] as any[] }),
      ])
      const groupById = new Map((groups || []).map((item) => [item.id, item]))
      const enrollmentById = new Map((enrollments || []).map((item) => [item.id, item]))
      const personById = new Map([...(profiles || []), ...(guests || [])].map((item) => [item.id, item]))
      const enriched = await Promise.all(rows.map(async (row) => {
        const group = groupById.get(row.group_id)
        const enrollment = enrollmentById.get(row.enrollment_id || group?.enrollment_id)
        const submitter = personById.get(row.submitted_by || row.submitted_by_guest_id || enrollment?.student_id)
        let fileUrl: string | null = null
        if (row.file_path) {
          const { data: signedFile } = await db.storage.from('student-submissions').createSignedUrl(row.file_path, 60 * 60)
          fileUrl = signedFile?.signedUrl || null
        }
        return { ...row, file_url: fileUrl, group_name: group?.group_name || '—', student_name: submitter?.full_name || submitter?.email || '—', course_name: enrollment?.courses?.title || '—' }
      }))
      return res.status(200).json({ records: enriched })
    }
    if (resource === 'payments') {
      const rows = data || []
      const workshopIds = Array.from(new Set(rows.map((row) => row.workshop_id).filter(Boolean)))
      const bookingIds = Array.from(new Set(rows.map((row) => row.booking_id).filter(Boolean)))
      const [{ data: linkedWorkshops }, { data: linkedBookings }] = await Promise.all([
        workshopIds.length ? db.from('school_workshops').select('id,school_id').in('id', workshopIds) : Promise.resolve({ data: [] as any[] }),
        bookingIds.length ? db.from('booking_requests').select('id,organization_name').in('id', bookingIds) : Promise.resolve({ data: [] as any[] }),
      ])
      const workshopById = new Map((linkedWorkshops || []).map((item) => [item.id, item]))
      const bookingById = new Map((linkedBookings || []).map((item) => [item.id, item.organization_name]))
      const schoolIds = Array.from(new Set(rows.map((row) => row.school_id || workshopById.get(row.workshop_id)?.school_id).filter(Boolean)))
      const enrollmentIds = Array.from(new Set(rows.map((row) => row.enrollment_id).filter(Boolean)))
      const [{ data: schools }, { data: enrollments }] = await Promise.all([
        schoolIds.length ? db.from('schools').select('id,name').in('id', schoolIds) : Promise.resolve({ data: [] as any[] }),
        enrollmentIds.length ? db.from('enrollments').select('id,student_id,course_id,courses(title)').in('id', enrollmentIds) : Promise.resolve({ data: [] as any[] }),
      ])
      const paymentStudentIds = Array.from(new Set((enrollments || []).map((item) => item.student_id)))
      const { data: paymentProfiles } = paymentStudentIds.length ? await db.from('profiles').select('id,full_name').in('id', paymentStudentIds) : { data: [] }
      const profileById = new Map((paymentProfiles || []).map((item) => [item.id, item.full_name]))
      const schoolById = new Map((schools || []).map((item) => [item.id, item.name]))
      const enrollmentById = new Map((enrollments || []).map((item) => [item.id, item]))
      return res.status(200).json({ records: rows.map((row) => ({ ...row, school_name: schoolById.get(row.school_id || workshopById.get(row.workshop_id)?.school_id) || bookingById.get(row.booking_id) || '—', student_name: profileById.get(enrollmentById.get(row.enrollment_id)?.student_id) || '—', course_name: enrollmentById.get(row.enrollment_id)?.courses?.title || row.course_type })) })
    }
    if (resource === 'students') {
      const { data: guestStudents } = await db.from('guest_students')
        .select('id,full_name,email,phone,created_at,school_id,workshop_id,cohort_id,schools(name),school_workshops(scheduled_date,workshop_type),workshop_cohorts(cohort_code),enrollments(id,course_id,enrollment_status,enrolled_at,current_course_day,courses(title,duration_days))')
        .order('created_at', { ascending: false }).limit(500)
      const guestRecords = (guestStudents || []).map((student) => ({
        ...student,
        guest_enrollment: true,
        enrollments: student.enrollments || [],
      }))
      const profileIds = (data || []).map((row) => row.id)
      const { data: studentRoles } = profileIds.length ? await db.from('user_roles').select('user_id,role').in('user_id', profileIds) : { data: [] }
      const adminIds = new Set((studentRoles || []).filter((item) => item.role === 'ADMIN' || item.role === 'SUPER_ADMIN').map((item) => item.user_id))
      const studentIdSet = new Set((studentRoles || []).filter((item) => item.role === 'STUDENT' && !adminIds.has(item.user_id)).map((item) => item.user_id))
      const studentProfiles = (data || []).filter((row) => studentIdSet.has(row.id))
      const ids = studentProfiles.map((row) => row.id)
      const [{ data: enrollments }, { data: attempts }, { data: certificates }, { data: progress }] =
        ids.length
          ? await Promise.all([
              db
                .from('enrollments')
                .select('student_id,enrollment_status,enrolled_at,completed_at,courses(title,duration_days)')
                .in('student_id', ids)
                .order('enrolled_at', { ascending: false }),
              db
                .from('quiz_attempts')
                .select('student_id,score_percentage,passed,submitted_at')
                .in('student_id', ids)
                .order('submitted_at', { ascending: false }),
              db.from('certificates').select('student_id,issued_at,certificate_number').in('student_id', ids),
              db
                .from('student_module_progress')
                .select('student_id,enrollment_id,module_id,is_completed,updated_at')
                .in('student_id', ids),
            ])
          : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }]
      return res.status(200).json({
        records: [...guestRecords, ...studentProfiles.map((student) => ({
          ...student,
          enrollments: (enrollments || []).filter((item) => item.student_id === student.id),
          quiz_attempts: (attempts || []).filter((item) => item.student_id === student.id),
          certificates: (certificates || []).filter((item) => item.student_id === student.id),
          progress: (progress || []).filter((item) => item.student_id === student.id),
        }))],
      })
    }
    if (resource === 'student-notes') {
      const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : ''
      if (!studentId) return jsonError(res, 400, 'Choose a student profile.')
      const { data, error } = await db
        .from('student_notes')
        .select('id,student_id,enrollment_id,module_id,note_content,updated_at')
        .eq('student_id', studentId)
        .order('updated_at', { ascending: false })
      if (error) return jsonError(res, 500, 'Student notes could not be loaded.')
      await db
        .from('admin_audit_log')
        .insert({
          actor_id: auth.user.id,
          action: 'ADMIN_STUDENT_SENSITIVE_NOTES_READ',
          record_type: 'profiles',
          record_id: studentId,
          metadata: { notes_count: data?.length || 0 },
        })
      return res.status(200).json({ notes: data })
    }
    return res.status(200).json({ records: data })
  }
  if (req.method === 'PATCH') {
    if (req.query.resource === 'notification') {
      const { id, isRead } = req.body || {}
      if (typeof id !== 'string' || typeof isRead !== 'boolean')
        return jsonError(res, 400, 'Notification update is invalid.')
      const { error } = await db.from('admin_notifications').update({ is_read: isRead }).eq('id', id)
      if (error) return jsonError(res, 400, 'Notification could not be updated.')
      return res.status(200).json({ updated: true })
    }
    const resource = String(req.query.resource || '')
    const table = tables[resource]
    const { id, status, answer } = req.body || {}
    if (!table || typeof id !== 'string' || typeof status !== 'string')
      return jsonError(res, 400, 'Record update is invalid.')
    const allowed: Record<string, string[]> = {
      bookings: ['NEW', 'CONTACTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED'],
      feedback: ['NEW', 'REVIEWED', 'RESOLVED'],
      questions: ['NEW', 'IN_PROGRESS', 'ANSWERED'],
    }
    if (!allowed[resource]?.includes(status)) return jsonError(res, 400, 'Status is invalid.')
    const payload: Record<string, unknown> =
      resource === 'feedback' ? { status } : { status, updated_at: new Date().toISOString() }
    if (resource === 'questions' && typeof answer === 'string') payload.answer = answer.slice(0, 10000)
    const { error } = await db.from(table).update(payload).eq('id', id)
    if (error) return jsonError(res, 400, 'Record could not be updated.')
    await db.from('admin_audit_log').insert({
      actor_id: auth.user.id,
      action: 'ADMIN_RECORD_UPDATE',
      record_type: resource,
      metadata: { id, status },
    })
    return res.status(200).json({ updated: true })
  }
  return jsonError(res, 405, 'Method not allowed.')
}
