import type { NextApiRequest,NextApiResponse } from 'next'
import {createAdminSupabaseClient} from '@/lib/backend/supabase'
import {jsonError} from '@/lib/backend/http'
export default async function handler(req:NextApiRequest,res:NextApiResponse): Promise<void> {if(req.method!=='GET')return jsonError(res,405,'Method not allowed.');try{const {data,error}=await createAdminSupabaseClient().from('courses').select('id,title,slug,description,duration_days,is_active,publication_state').eq('is_active',true).eq('publication_state','PUBLISHED').order('duration_days');if(error)throw error;return res.status(200).json({courses:data})}catch(e){console.error(e);return jsonError(res,503,'Courses are temporarily unavailable.')}}
