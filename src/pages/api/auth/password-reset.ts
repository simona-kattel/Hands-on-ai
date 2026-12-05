import type { NextApiRequest,NextApiResponse } from 'next'
import {z} from 'zod'
import {createRequestSupabaseClient} from '@/lib/backend/supabase'
import {jsonError} from '@/lib/backend/http'
export default async function handler(req:NextApiRequest,res:NextApiResponse): Promise<void> {if(req.method!=='POST')return jsonError(res,405,'Method not allowed.');const p=z.object({email:z.string().email()}).safeParse(req.body);if(!p.success)return jsonError(res,400,'Enter a valid email.');const {error}=await createRequestSupabaseClient(req,res).auth.resetPasswordForEmail(p.data.email,{redirectTo:process.env.PASSWORD_RESET_REDIRECT_URL});if(error)return jsonError(res,400,error.message);return res.status(200).json({sent:true})}
