import type {NextApiRequest,NextApiResponse} from 'next'
import {createAdminSupabaseClient} from '@/lib/backend/supabase'
import {jsonError} from '@/lib/backend/http'
export default async function handler(req:NextApiRequest,res:NextApiResponse): Promise<void> {res.setHeader('Cache-Control','no-store');if(req.method!=='GET')return jsonError(res,405,'Method not allowed.');try{const {data,error}=await createAdminSupabaseClient().from('feedback').select('id,name,message,created_at').eq('status','RESOLVED').not('message','is',null).order('created_at',{ascending:false}).limit(30);if(error)throw error;return res.status(200).json({feedback:data})}catch(error){console.error('Public feedback retrieval failed:',error);return jsonError(res,503,'Feedback could not be loaded.')}}
