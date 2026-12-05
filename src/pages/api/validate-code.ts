import type { NextApiRequest, NextApiResponse } from 'next'
export default function handler(req: NextApiRequest, res: NextApiResponse): void {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Allow', 'POST')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  res.status(410).json({
    error: 'Please use the Join Now form with your name, email, phone number, and workshop access code.',
  })
}
