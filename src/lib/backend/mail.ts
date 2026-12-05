import { createHash } from 'node:crypto'

type Mail = { subject: string; text: string; replyTo?: string; idempotencyKey?: string }

const contactAddress = 'handsonainp@gmail.com'

export async function sendAdminEmail(mail: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM_EMAIL
  if (!key || !from) return false
  const idempotencyKey = mail.idempotencyKey || `mail-${createHash('sha256').update(`${mail.subject}\n${mail.text}\n${mail.replyTo || ''}`).digest('hex')}`
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ from, to: [contactAddress], subject: mail.subject, text: mail.text, ...(mail.replyTo ? { reply_to: mail.replyTo } : {}) }),
  })
  if (!response.ok) throw new Error(`The email provider rejected the notification (${response.status}).`)
  return true
}
