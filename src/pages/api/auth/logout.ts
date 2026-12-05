import type { NextApiRequest, NextApiResponse } from 'next'
import { createRequestSupabaseClient } from '@/lib/backend/supabase'
import { jsonError } from '@/lib/backend/http'
export default async function handler(req:NextApiRequest,res:NextApiResponse): Promise<void> {if(req.method!=='POST')return jsonError(res,405,'Method not allowed.');const {error}=await createRequestSupabaseClient(req,res).auth.signOut();if(error)return jsonError(res,400,error.message);return res.status(200).json({signedOut:true})}
