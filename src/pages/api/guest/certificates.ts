import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { getGuestEnrollment } from '@/lib/backend/guest-session'
import { jsonError } from '@/lib/backend/http'
import { buildCertificatePdf } from '@/lib/backend/certificate-pdf'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  res.setHeader('Cache-Control','no-store')
  if(req.method!=='POST'&&req.method!=='GET')return jsonError(res,405,'Method not allowed.')
  const session=await getGuestEnrollment(req)
  const enrollment=session?.enrollments as Record<string,any>|undefined
  const guestId=session?.guest_student_id as string|undefined
  if(!enrollment||!guestId)return jsonError(res,401,'Your workshop session has expired.')
  const db=createAdminSupabaseClient()
  const [{data:course},{data:progress},{data:modules},{data:attempts}]=await Promise.all([
    db.from('courses').select('id,title,assessment_config').eq('id',enrollment.course_id).single(),
    db.from('guest_course_progress').select('completed_modules').eq('enrollment_id',enrollment.id).maybeSingle(),
    db.from('modules').select('module_order').eq('course_id',enrollment.course_id).eq('publication_state','PUBLISHED'),
    db.from('quiz_attempts').select('score_percentage,passed').eq('enrollment_id',enrollment.id).eq('course_id',enrollment.course_id).eq('passed',true).order('submitted_at',{ascending:false}).limit(1),
  ])
  const required=new Set((modules||[]).map(m=>m.module_order))
  const completed=new Set(progress?.completed_modules||[])
  if(!course||Array.from(required).some(i=>!completed.has(i)))return jsonError(res,403,'Complete all course modules before requesting a certificate.')
  const passing=Number((course.assessment_config as Record<string,unknown>|undefined)?.passingPercentage||60)
  const attempt=attempts?.[0]
  if(!attempt||Number(attempt.score_percentage)<passing)return jsonError(res,403,`A passing assessment score of ${passing}% is required.`)
  let {data:certificate}=await db.from('certificates').select('*').eq('enrollment_id',enrollment.id).maybeSingle()
  if(req.method==='POST'&&!certificate){
    const number=`HOAI-${new Date().getFullYear()}-${crypto.randomUUID().slice(0,8).toUpperCase()}`
    const {data,error}=await db.from('certificates').insert({student_id:null,guest_student_id:guestId,enrollment_id:enrollment.id,course_id:course.id,certificate_number:number,student_name:enrollment.guest_students?.full_name||'Student',score_percentage:attempt.score_percentage}).select().single()
    if(error||!data){const {data:existing}=await db.from('certificates').select('*').eq('enrollment_id',enrollment.id).maybeSingle();if(!existing)return jsonError(res,500,'Certificate record could not be created.');certificate=existing}else certificate=data
  }
  if(certificate&&!certificate.certificate_file_path){
    const pdf=await buildCertificatePdf({studentName:certificate.student_name,courseName:course.title,issuedAt:new Date(certificate.issued_at),certificateNumber:certificate.certificate_number})
    const filePath=`guest/${guestId}/${certificate.id}.pdf`
    const {error:uploadError}=await db.storage.from('certificates').upload(filePath,pdf,{contentType:'application/pdf',upsert:true})
    if(uploadError)return jsonError(res,503,'Certificate was recorded but its PDF could not be stored.')
    const {error:pathError}=await db.from('certificates').update({certificate_file_path:filePath}).eq('id',certificate.id)
    if(pathError)return jsonError(res,503,'Certificate was created but its download could not be activated.')
    certificate.certificate_file_path=filePath
  }
  if(!certificate)return jsonError(res,404,'Certificate has not been issued.')
  if(!certificate.certificate_file_path)return jsonError(res,503,'Certificate PDF has not been stored.')
  const {data:signed,error}=await db.storage.from('certificates').createSignedUrl(certificate.certificate_file_path,60,{download:`${certificate.certificate_number}.pdf`})
  if(error||!signed)return jsonError(res,503,'Certificate download is unavailable.')
  return res.status(200).json({certificate,url:signed.signedUrl})
}
