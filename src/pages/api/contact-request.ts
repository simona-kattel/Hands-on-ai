import type { NextApiRequest, NextApiResponse } from 'next'
import { createAdminSupabaseClient } from '@/lib/backend/supabase'
import { cleanText } from '@/lib/backend/http'
import { sendAdminEmail } from '@/lib/backend/mail'

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Method not allowed.' }); return }
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  const type = body.type === 'booking' || body.type === 'question' ? body.type : ''
  const email = cleanText(body.email, 254).toLowerCase()
  const name = cleanText(body.name ?? body.contact, 120)
  if (!type) { res.status(400).json({ error: 'Choose a valid request type.' }); return }
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.status(400).json({ error: 'Enter a valid name and email address.' }); return }
  if (type === 'question') {
    const question = cleanText(body.question, 5000)
    if (question.length < 5) { res.status(400).json({ error: 'Your question must be between 5 and 5000 characters.' }); return }
    const subjectLine = cleanText(body.subject, 180) || 'General question'
    try {
      const db = createAdminSupabaseClient()
      const { data, error } = await db.from('student_questions').insert({ name, email, subject: subjectLine, question }).select('id').single()
      if (error) throw error
      await db.from('admin_notifications').insert({ event_type: 'question_submitted', title: 'New question', message: `${name} submitted a question.`, related_record_id: data.id })
      let emailSent = false
      let notificationError: string | undefined
      try { emailSent = await sendAdminEmail({ subject: 'New Hands On AI question', text: `Name: ${name}\nEmail: ${email}\nSubject: ${subjectLine}\n\n${question}`, replyTo: email }) }
      catch (mailError) { console.error('Question notification email failed:', mailError); notificationError = 'Your question was saved, but the team email could not be sent. Please email handsonainp@gmail.com directly.' }
      if (!emailSent && !notificationError) notificationError = 'Your question was saved, but email notifications are not configured on the server.'
      res.status(201).json({ saved: true, emailSent, notificationError })
    } catch (error) { console.error('Question persistence failed:', error); res.status(503).json({ error: 'Your question could not be saved. Please try again later.' }) }
    return
  }

  const organization = cleanText(body.organization, 180)
  const phone = cleanText(body.phone, 40)
  const plan = body.plan === '1-Day Workshop' || body.plan === '3-Day Workshop' ? body.plan : ''
  const message = cleanText(body.message, 5000)
  const preferredDate = cleanText(body.preferredDate, 20)
  const studentCount = Number(body.studentCount)
  if (!organization || !phone || !plan || (preferredDate && !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) || (body.studentCount && (!Number.isInteger(studentCount) || studentCount < 1 || studentCount > 10000))) { res.status(400).json({ error: 'Complete valid organization, phone number, workshop plan, date, and student count fields.' }); return }
  try {
    const db = createAdminSupabaseClient()
    const { data, error } = await db.from('booking_requests').insert({ organization_name: organization, contact_person: name, email, phone, requested_course: plan === '1-Day Workshop' ? '1-Day Hands On AI' : '3-Day Hands On AI', preferred_date: preferredDate || null, student_count: body.studentCount ? studentCount : null, message }).select('id').single()
    if (error) throw error
    await db.from('admin_notifications').insert({ event_type: 'booking_request_submitted', title: 'New booking request', message: `${organization} requested a ${plan}.`, related_record_id: data.id })
    let emailSent = false
    let notificationError: string | undefined
    try { emailSent = await sendAdminEmail({ subject: `New Hands On AI booking: ${organization}`, text: `Organization: ${organization}\nContact: ${name}\nEmail: ${email}\nPhone: ${phone}\nCourse: ${plan}\nDate: ${preferredDate || 'Not provided'}\nStudents: ${body.studentCount || 'Not provided'}\n\n${message}`, replyTo: email }) }
    catch (mailError) { console.error('Booking notification email failed:', mailError); notificationError = 'Your workshop request was saved, but the team email could not be sent. Please email handsonainp@gmail.com directly.' }
    if (!emailSent && !notificationError) notificationError = 'Your workshop request was saved, but email notifications are not configured on the server.'
    res.status(201).json({ saved: true, emailSent, notificationError })
  } catch (error) { console.error('Booking persistence failed:', error); res.status(503).json({ error: 'Your booking request could not be saved. Please try again later.' }) }
}
