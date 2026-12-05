import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { getUser, jsonError } from '@/lib/backend/http'

const input = z.object({ action: z.enum(['plan','submit']), courseId: z.string().uuid().optional(), groupId: z.string().uuid().optional(), submissionId: z.string().uuid().optional(), groupName: z.string().trim().min(1).max(120), projectTitle: z.string().trim().min(1).max(200), projectType: z.string().trim().min(1).max(80), aiTool: z.string().max(120).optional(), description: z.string().max(5000), generatedContent: z.string().max(50000).optional(), filePath: z.string().max(500).optional() })

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control','no-store')
  const session = await getGuestEnrollment(req)
  const enrollment = session?.enrollments as Record<string, any> | undefined
  const guestStudentId = session?.guest_student_id
  const db = createAdminSupabaseClient()
  if (!enrollment || !guestStudentId) {
    const { user } = await getUser(req, res)
    if (!user) return jsonError(res,401,'Your workshop session has expired.')
    if (req.method === 'GET') {
      const { data, error } = await db.from('group_members').select('group_id,course_groups(id,enrollment_id,group_name,created_at,group_submissions(id,project_title,project_type,ai_tool,project_description,generated_content,file_path,submission_status,created_at))').eq('student_id',user.id)
      if (error) return jsonError(res,500,'Group projects could not be loaded.')
      return res.status(200).json({groups:data||[]})
    }
    if (req.method !== 'POST') return jsonError(res,405,'Method not allowed.')
    const registeredInput = input.safeParse(req.body)
    if (!registeredInput.success || !registeredInput.data.courseId) return jsonError(res,400,'Group project details are invalid.')
    const item = registeredInput.data
    const { data: selectedEnrollment } = await db.from('enrollments').select('id,course_id,cohort_id').eq('course_id',item.courseId).eq('student_id',user.id).in('enrollment_status',['ACTIVE','COMPLETED']).maybeSingle()
    if (!selectedEnrollment) return jsonError(res,403,'This course enrollment does not belong to your account.')
    if (item.filePath && (!item.groupId || !item.filePath.startsWith(`${user.id}/${item.groupId}/`))) return jsonError(res,403,'The attached file does not belong to your project group.')
    let groupId = item.groupId
    if (groupId) {
      const { data: group } = await db.from('course_groups').select('id,enrollment_id,group_name').eq('id',groupId).maybeSingle()
      const { data: ownerEnrollment } = group ? await db.from('enrollments').select('course_id,cohort_id').eq('id',group.enrollment_id).maybeSingle() : {data:null}
      if (!group || ownerEnrollment?.course_id !== selectedEnrollment.course_id || ownerEnrollment?.cohort_id !== selectedEnrollment.cohort_id) return jsonError(res,403,'This group is not part of your course cohort.')
      const { data: membership } = await db.from('group_members').select('id').eq('group_id',groupId).eq('student_id',user.id).maybeSingle()
      if (!membership) { const {error}=await db.from('group_members').insert({group_id:groupId,student_id:user.id}); if(error)return jsonError(res,400,'You could not join this group.') }
    } else {
      if (item.action !== 'plan') return jsonError(res,400,'Create or join a group before submitting the project.')
      const {data:group,error}=await db.from('course_groups').insert({enrollment_id:selectedEnrollment.id,group_name:item.groupName,created_by:user.id}).select('id').single()
      if(error||!group)return jsonError(res,400,'Group could not be created.')
      groupId=group.id
      const {error:memberError}=await db.from('group_members').insert({group_id:groupId,student_id:user.id})
      if(memberError)return jsonError(res,400,'Group was created but membership could not be saved.')
    }
    const values={group_id:groupId,enrollment_id:selectedEnrollment.id,submitted_by:user.id,submitted_by_guest_id:null,project_title:item.projectTitle,project_type:item.action==='plan'?'GROUP_PLAN':item.projectType,ai_tool:item.aiTool||null,project_description:item.description,generated_content:item.generatedContent||null,file_path:item.filePath||null,submission_status:item.action==='plan'?'DRAFT':'SUBMITTED',updated_at:new Date().toISOString()}
    let submission: any
    if(item.submissionId){const {data,error}=await db.from('group_submissions').update(values).eq('id',item.submissionId).eq('group_id',groupId).eq('submitted_by',user.id).eq('submission_status','DRAFT').select().single();if(error)return jsonError(res,400,'Draft group activity could not be updated.');submission=data}
    else {const {data,error}=await db.from('group_submissions').insert(values).select().single();if(error)return jsonError(res,400,'Group activity could not be saved.');submission=data}
    return res.status(item.action==='plan'?200:201).json({groupId,submission})
  }
  if (req.method === 'GET') {
    const { data: memberships, error } = await db.from('group_members').select('group_id,course_groups(id,enrollment_id,group_name,created_at,group_submissions(id,project_title,project_type,ai_tool,project_description,generated_content,file_path,submission_status,created_at))').eq('guest_student_id',guestStudentId)
    if (error) return jsonError(res,500,'Group projects could not be loaded.')
    return res.status(200).json({ groups: memberships || [] })
  }
  if (req.method !== 'POST') return jsonError(res,405,'Method not allowed.')
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return jsonError(res,400,'Group project details are invalid.')
  if (parsed.data.filePath && !parsed.data.filePath.startsWith(`guest/${guestStudentId}/`)) return jsonError(res,403,'The attached file does not belong to your workshop account.')
  let groupId = parsed.data.groupId
  if (groupId) {
    const { data: group } = await db.from('course_groups').select('id,enrollment_id,group_name').eq('id',groupId).maybeSingle()
    const { data: ownerEnrollment } = group ? await db.from('enrollments').select('id,course_id,cohort_id').eq('id',group.enrollment_id).maybeSingle() : { data:null }
    if (!group || ownerEnrollment?.course_id !== enrollment.course_id || ownerEnrollment?.cohort_id !== enrollment.cohort_id) return jsonError(res,403,'This group is not part of your course cohort.')
    const { data: membership } = await db.from('group_members').select('id').eq('group_id',groupId).eq('guest_student_id',guestStudentId).maybeSingle()
    if (!membership) {
      const { error: memberError } = await db.from('group_members').insert({ group_id:groupId, guest_student_id:guestStudentId })
      if (memberError) return jsonError(res,400,'You could not join this group.')
    }
  } else {
    if (parsed.data.action !== 'plan') return jsonError(res,400,'Create or join a group before submitting the project.')
    const { data: group, error } = await db.from('course_groups').insert({ enrollment_id:enrollment.id,group_name:parsed.data.groupName,created_by:null,created_by_guest_id:guestStudentId }).select('id').single()
    if (error || !group) return jsonError(res,400,'Group could not be created.')
    groupId=group.id
    const { error: memberError } = await db.from('group_members').insert({ group_id:groupId,guest_student_id:guestStudentId })
    if (memberError) return jsonError(res,400,'Group was created but membership could not be saved.')
  }
  const values = { group_id:groupId,enrollment_id:enrollment.id,submitted_by:null,submitted_by_guest_id:guestStudentId,project_title:parsed.data.projectTitle,project_type:parsed.data.action==='plan'?'GROUP_PLAN':parsed.data.projectType,ai_tool:parsed.data.aiTool||null,project_description:parsed.data.description,generated_content:parsed.data.generatedContent||null,file_path:parsed.data.filePath||null,submission_status:parsed.data.action==='plan'?'DRAFT':'SUBMITTED',updated_at:new Date().toISOString() }
  let submission: any
  if (parsed.data.submissionId) {
    const { data,error } = await db.from('group_submissions').update(values).eq('id',parsed.data.submissionId).eq('group_id',groupId).eq('submitted_by_guest_id',guestStudentId).eq('submission_status','DRAFT').select().single()
    if (error) return jsonError(res,400,'Draft group activity could not be updated.')
    submission=data
  } else {
    const { data,error } = await db.from('group_submissions').insert(values).select().single()
    if (error) return jsonError(res,400,'Group activity could not be saved.')
    submission=data
  }
  return res.status(parsed.data.action==='plan'?200:201).json({ groupId, submission })
}
