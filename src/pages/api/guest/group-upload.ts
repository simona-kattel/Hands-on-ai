import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { getUser, jsonError } from '@/lib/backend/http'

const input = z.object({ groupId: z.string().uuid(), fileName: z.string().min(1).max(180), contentType: z.enum(['image/png','image/jpeg','image/webp','application/pdf','text/plain']), size: z.number().int().positive().max(10*1024*1024) })

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') return jsonError(res,405,'Method not allowed.')
  const session=await getGuestEnrollment(req)
  const enrollment=session?.enrollments as Record<string,any>|undefined
  const guestId=session?.guest_student_id as string|undefined
  const parsed=input.safeParse(req.body)
  if(!parsed.success)return jsonError(res,400,'File details are invalid.')
  const db=createAdminSupabaseClient()
  if(!enrollment||!guestId){
    const {user}=await getUser(req,res)
    if(!user)return jsonError(res,401,'Your course session has expired.')
    const {data:membership}=await db.from('group_members').select('id').eq('group_id',parsed.data.groupId).eq('student_id',user.id).maybeSingle()
    const {data:group}=await db.from('course_groups').select('enrollment_id').eq('id',parsed.data.groupId).maybeSingle()
    const {data:groupEnrollment}=group?await db.from('enrollments').select('id,course_id').eq('id',group.enrollment_id).eq('student_id',user.id).in('enrollment_status',['ACTIVE','COMPLETED']).maybeSingle():{data:null}
    if(!membership||!groupEnrollment)return jsonError(res,403,'Join the project group before uploading files.')
    const safeName=parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g,'_')
    const path=`${user.id}/${parsed.data.groupId}/${crypto.randomUUID()}-${safeName}`
    const {data,error}=await db.storage.from('student-submissions').createSignedUploadUrl(path)
    if(error||!data)return jsonError(res,503,'A secure upload link could not be created.')
    return res.status(200).json({path:data.path,token:data.token})
  }
  const {data:membership}=await db.from('group_members').select('id').eq('group_id',parsed.data.groupId).eq('guest_student_id',guestId).maybeSingle()
  if(!membership)return jsonError(res,403,'Join the project group before uploading files.')
  const safeName=parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g,'_')
  const path=`guest/${guestId}/${parsed.data.groupId}/${crypto.randomUUID()}-${safeName}`
  const {data,error}=await db.storage.from('student-submissions').createSignedUploadUrl(path)
  if(error||!data)return jsonError(res,503,'A secure upload link could not be created.')
  return res.status(200).json({path:data.path,token:data.token})
}
