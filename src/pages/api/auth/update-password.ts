import type {NextApiRequest,NextApiResponse} from 'next'
import {z} from 'zod'
import {createRequestSupabaseClient} from '@/lib/backend/supabase'
import {jsonError} from '@/lib/backend/http'
export default async function handler(req:NextApiRequest,res:NextApiResponse): Promise<void> {if(req.method!=='POST')return jsonError(res,405,'Method not allowed.');const p=z.object({password:z.string().min(8).max(128)}).safeParse(req.body);if(!p.success)return jsonError(res,400,'Password must be at least eight characters.');const {data:{user},error}=await createRequestSupabaseClient(req,res).auth.getUser();if(error||!user)return jsonError(res,401,'Open the password reset link from your email first.');const result=await createRequestSupabaseClient(req,res).auth.updateUser({password:p.data.password});if(result.error)return jsonError(res,400,result.error.message);return res.status(200).json({updated:true})}
