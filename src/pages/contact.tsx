import React, { FormEvent, useRef, useState } from 'react'
import { Alert, Box, Button, Container, Grid, Link, MenuItem, Stack, TextField, Typography, CircularProgress } from '@mui/material'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import Facebook from '@mui/icons-material/Facebook'
import Instagram from '@mui/icons-material/Instagram'
import LinkedIn from '@mui/icons-material/LinkedIn'
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded'
import MusicNote from '@mui/icons-material/MusicNote'
import WhatsApp from '@mui/icons-material/WhatsApp'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

type RequestType = 'question' | 'booking'
type Social = { name: string; href: string; icon: JSX.Element }

const Contact: NextPageWithLayout = (): JSX.Element => {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [questionName, setQuestionName] = useState('')
  const [questionEmail, setQuestionEmail] = useState('')
  const [question, setQuestion] = useState('')
  const [booking, setBooking] = useState({ organization: '', contact: '', email: '', phone: '', plan: '1-Day Workshop', studentCount: '', message: '' })
  const [feedbackState, setFeedbackState] = useState('idle')
  const [feedbackError, setFeedbackError] = useState('')
  const [requestState, setRequestState] = useState<Record<RequestType, string>>({ question: '', booking: '' })
  const [requestNotices, setRequestNotices] = useState<Record<RequestType, string>>({ question: '', booking: '' })
  const key = useRef(typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()))

  const feedbackSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (feedbackState === 'loading') return
    setFeedbackState('loading')
    setFeedbackError('')
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message, submissionKey: key.current }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setFeedbackState('success')
      key.current = String(Date.now())
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : 'Feedback could not be saved. Please try again.')
      setFeedbackState('error')
    }
  }

  const requestSubmit = async (event: FormEvent<HTMLFormElement>, type: RequestType, payload: Record<string, string>): Promise<void> => {
    event.preventDefault()
    if (requestState[type] === 'loading') return
    setRequestState((current) => ({ ...current, [type]: 'loading' }))
    setRequestNotices((current) => ({ ...current, [type]: '' }))
    try {
      const response = await fetch('/api/contact-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, ...payload }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setRequestNotices((current) => ({
        ...current,
        [type]: data.emailSent
          ? 'Your request was saved and the team was notified.'
          : data.notificationError || 'Your request was saved, but the team notification could not be sent.',
      }))
      setRequestState((current) => ({ ...current, [type]: 'success' }))
    } catch (error) {
      setRequestState((current) => ({ ...current, [type]: error instanceof Error ? error.message : 'Request could not be sent.' }))
    }
  }

  const socials: Social[] = [
    { name: 'Facebook', href: process.env.NEXT_PUBLIC_FACEBOOK_URL || '', icon: <Facebook /> },
    { name: 'TikTok', href: process.env.NEXT_PUBLIC_TIKTOK_URL || '', icon: <MusicNote /> },
    { name: 'LinkedIn', href: process.env.NEXT_PUBLIC_LINKEDIN_URL || '', icon: <LinkedIn /> },
    { name: 'Instagram', href: process.env.NEXT_PUBLIC_INSTAGRAM_URL || '', icon: <Instagram /> },
  ].filter((social) => Boolean(social.href))

  const startAnotherRequest = (type: RequestType): void => {
    setRequestState((current) => ({ ...current, [type]: '' }))
    setRequestNotices((current) => ({ ...current, [type]: '' }))
  }

  const cardSx = {
    height: '100%',
    p: { xs: 2.5, md: 3.5 },
    border: '1px solid rgba(23,40,64,.08)',
    borderRadius: 5,
    bgcolor: 'white',
    boxShadow: '0 12px 36px rgba(23,40,64,.045)',
  }
  const fieldSx = {
    '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: '#FBFBFC' },
    '& .MuiOutlinedInput-root.Mui-focused': { bgcolor: 'white' },
  }
  const buttonSx = {
    minHeight: 48,
    borderRadius: 99,
    px: 2.5,
    textTransform: 'none',
    fontWeight: 700,
    transition: 'transform 180ms ease, box-shadow 180ms ease',
    '&:hover': { transform: 'translateY(-1px)' },
    '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } },
  }

  return (
    <Box sx={{ minHeight: '70vh', py: { xs: 5, md: 8 }, bgcolor: '#F5F5F7' }}>
      <Container maxWidth="lg">
        <Box sx={{ maxWidth: 800, mx: 'auto', textAlign: 'center', mb: { xs: 4, md: 6 }, animation: 'contact-enter 550ms cubic-bezier(.2,.7,.2,1) both', '@keyframes contact-enter': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'translateY(0)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
          <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>CONTACT HANDS ON AI</Typography>
          <Typography component="h1" sx={{ mt: 1, fontSize: 'clamp(38px, 6vw, 64px)', letterSpacing: '-.05em', lineHeight: 1.04, fontWeight: 650 }}>Let’s make learning<br />more hands-on.</Typography>
          <Typography color="text.secondary" sx={{ maxWidth: 600, mx: 'auto', mt: 2, fontSize: { xs: 16, md: 18 }, lineHeight: 1.7 }}>Ask about a course, plan a school workshop, or share an idea with our team.</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} justifyContent="center" sx={{ mt: 3 }}>
            <Button href="#book-us" variant="contained" endIcon={<ArrowForwardRounded />} sx={buttonSx}>Plan a workshop</Button>
            <Button href="#ask-a-question" variant="outlined" sx={{ ...buttonSx, borderColor: 'rgba(23,40,64,.22)', color: 'primary.main' }}>Ask a question</Button>
          </Stack>
        </Box>

        <Grid container spacing={2.5} alignItems="stretch">
          <Grid item xs={12} md={4}>
            <Box sx={{ ...cardSx, display: 'flex', flexDirection: 'column', background: 'linear-gradient(155deg,#172840 0%,#0D192B 100%)', color: 'white', border: 0 }}>
              <Box sx={{ width: 48, height: 48, borderRadius: 3, display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,.1)', color: 'secondary.light', mb: 2 }}><WhatsApp /></Box>
              <Typography component="h2" sx={{ fontSize: 24, fontWeight: 700 }}>Talk to a real person</Typography>
              <Typography sx={{ mt: 1, color: 'rgba(255,255,255,.72)', lineHeight: 1.7 }}>We can help you choose a course or find a workshop format that fits your group.</Typography>
              <Button component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" variant="contained" color="secondary" startIcon={<WhatsApp />} sx={{ ...buttonSx, mt: 2.5, alignSelf: 'flex-start' }}>Chat on WhatsApp</Button>
              <Box sx={{ mt: 'auto', pt: 4 }}>
                <Typography variant="overline" sx={{ letterSpacing: 1.3, color: 'rgba(255,255,255,.56)' }}>EMAIL US</Typography>
                <Link href="mailto:handsonainp@gmail.com" color="inherit" underline="hover" sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: .5, fontWeight: 650 }}><MailOutlineRounded fontSize="small" />handsonainp@gmail.com</Link>
                {socials.length > 0 && <Stack direction="row" spacing={.75} sx={{ mt: 2 }}>
                  {socials.map((social) => <Link key={social.name} href={social.href} target="_blank" rel="noopener noreferrer" aria-label={`Visit Hands On AI on ${social.name}`} title={social.name} color="inherit" sx={{ display: 'grid', placeItems: 'center', width: 40, height: 40, borderRadius: '50%', bgcolor: 'rgba(255,255,255,.08)', transition: 'background 160ms ease, transform 160ms ease', '&:hover': { bgcolor: 'rgba(255,255,255,.16)', transform: 'translateY(-2px)' }, '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } } }}>{social.icon}</Link>)}
                </Stack>}
              </Box>
            </Box>
          </Grid>

          <Grid item xs={12} md={8}>
            <Box id="book-us" sx={{ ...cardSx, scrollMarginTop: '96px' }}>
              <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 1.6 }}>WORKSHOP ENQUIRY</Typography>
              <Typography component="h2" sx={{ fontSize: { xs: 23, md: 27 }, fontWeight: 700, letterSpacing: '-.025em', mt: .25 }}>Bring a workshop to your group</Typography>
              <Typography color="text.secondary" sx={{ mb: 2.5 }}>Tell us a little about your school or organization. We’ll follow up with the details.</Typography>
              {requestState.booking === 'success' ? <Stack spacing={2} alignItems="flex-start"><Alert severity={requestNotices.booking.includes('could not') || requestNotices.booking.includes('not configured') ? 'warning' : 'success'} sx={{ width: '100%', borderRadius: 2.5 }}>{requestNotices.booking}</Alert><Button onClick={() => startAnotherRequest('booking')} variant="outlined" sx={buttonSx}>Send another request</Button></Stack> : (
                <Box component="form" onSubmit={(event: FormEvent<HTMLFormElement>) => requestSubmit(event, 'booking', booking)} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, ...fieldSx }}>
                  <TextField label="School or organization" value={booking.organization} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, organization: event.target.value })} required inputProps={{ maxLength: 180 }} />
                  <TextField label="Contact person" value={booking.contact} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, contact: event.target.value })} required inputProps={{ maxLength: 120 }} />
                  <TextField label="Email address" type="email" value={booking.email} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, email: event.target.value })} required inputProps={{ maxLength: 254 }} />
                  <TextField label="Phone number" type="tel" value={booking.phone} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, phone: event.target.value })} required inputProps={{ maxLength: 40 }} />
                  <TextField select label="Workshop plan" value={booking.plan} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, plan: event.target.value })}>
                    <MenuItem value="1-Day Workshop">1-Day workshop</MenuItem><MenuItem value="3-Day Workshop">3-Day workshop</MenuItem>
                  </TextField>
                  <TextField label="Group size (optional)" type="number" value={booking.studentCount} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, studentCount: event.target.value })} inputProps={{ min: 1, max: 10000 }} />
                  <TextField label="Anything else we should know?" value={booking.message} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setBooking({ ...booking, message: event.target.value })} multiline minRows={3} maxRows={6} inputProps={{ maxLength: 5000 }} sx={{ gridColumn: { sm: '1 / -1' } }} />
                  {requestState.booking && requestState.booking !== 'loading' && <Alert severity="error" sx={{ gridColumn: { sm: '1 / -1' }, borderRadius: 2.5 }}>{requestState.booking}</Alert>}
                  <Button type="submit" variant="contained" disabled={requestState.booking === 'loading'} endIcon={requestState.booking === 'loading' ? <CircularProgress size={16} color="inherit" /> : <ArrowForwardRounded />} sx={{ ...buttonSx, gridColumn: { sm: '1 / -1' }, justifySelf: 'start' }}>{requestState.booking === 'loading' ? 'Sending request…' : 'Request a workshop'}</Button>
                </Box>
              )}
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box id="ask-a-question" sx={{ ...cardSx, scrollMarginTop: '96px' }}>
              <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 1.6 }}>QUESTIONS</Typography>
              <Typography component="h2" sx={{ fontSize: 24, fontWeight: 700, mt: .25 }}>What would you like to know?</Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>Send us your question and we’ll get back to you.</Typography>
              {requestState.question === 'success' ? <Stack spacing={2} alignItems="flex-start"><Alert severity={requestNotices.question.includes('could not') || requestNotices.question.includes('not configured') ? 'warning' : 'success'} sx={{ width: '100%', borderRadius: 2.5 }}>{requestNotices.question}</Alert><Button onClick={() => startAnotherRequest('question')} variant="outlined" sx={buttonSx}>Ask another question</Button></Stack> : (
                <Box component="form" onSubmit={(event: FormEvent<HTMLFormElement>) => requestSubmit(event, 'question', { name: questionName, email: questionEmail, question })} sx={{ display: 'grid', gap: 1.5, ...fieldSx }}>
                  <TextField label="Your name" value={questionName} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuestionName(event.target.value)} required inputProps={{ maxLength: 120 }} />
                  <TextField label="Email address" type="email" value={questionEmail} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuestionEmail(event.target.value)} required inputProps={{ maxLength: 254 }} />
                  <TextField label="Your question" value={question} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuestion(event.target.value)} multiline minRows={3} required inputProps={{ maxLength: 5000 }} />
                  {requestState.question && requestState.question !== 'loading' && <Alert severity="error" sx={{ borderRadius: 2.5 }}>{requestState.question}</Alert>}
                  <Button type="submit" variant="contained" disabled={requestState.question === 'loading'} endIcon={requestState.question === 'loading' ? <CircularProgress size={16} color="inherit" /> : <ArrowForwardRounded />} sx={{ ...buttonSx, justifySelf: 'start' }}>{requestState.question === 'loading' ? 'Sending…' : 'Send question'}</Button>
                </Box>
              )}
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box id="feedback" sx={{ ...cardSx, scrollMarginTop: '96px' }}>
              <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 1.6 }}>FEEDBACK</Typography>
              <Typography component="h2" sx={{ fontSize: 24, fontWeight: 700, mt: .25 }}>Help us make learning better</Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>Your feedback helps us improve our classes and courses.</Typography>
              {feedbackState === 'success' ? <Stack spacing={2} alignItems="flex-start"><Alert severity="success" sx={{ width: '100%', borderRadius: 2.5 }}>Thank you. Your feedback has been saved.</Alert><Button onClick={() => { setFeedbackState('idle'); setName(''); setEmail(''); setMessage('') }} variant="outlined" sx={buttonSx}>Send more feedback</Button></Stack> : (
                <Box component="form" onSubmit={feedbackSubmit} sx={{ display: 'grid', gap: 1.5, ...fieldSx }}>
                  <TextField label="Name (optional)" value={name} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)} inputProps={{ maxLength: 120 }} />
                  <TextField label="Email (optional)" type="email" value={email} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setEmail(event.target.value)} inputProps={{ maxLength: 254 }} />
                  <TextField label="Your feedback" value={message} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setMessage(event.target.value)} multiline minRows={3} required inputProps={{ maxLength: 5000 }} />
                  {feedbackState === 'error' && <Alert severity="error" sx={{ borderRadius: 2.5 }}>{feedbackError}</Alert>}
                  <Button type="submit" variant="contained" disabled={feedbackState === 'loading'} endIcon={feedbackState === 'loading' ? <CircularProgress size={16} color="inherit" /> : <ArrowForwardRounded />} sx={{ ...buttonSx, justifySelf: 'start' }}>{feedbackState === 'loading' ? 'Saving…' : 'Send feedback'}</Button>
                </Box>
              )}
            </Box>
          </Grid>
        </Grid>
        <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 3 }}>Prefer email? <Link href="mailto:handsonainp@gmail.com" underline="hover" sx={{ fontWeight: 700 }}>Write to our team</Link></Typography>
      </Container>
    </Box>
  )
}

Contact.getLayout = (page) => <MainLayout>{page}</MainLayout>
export default Contact
