import React, { FormEvent, useEffect, useState } from 'react'
import Head from 'next/head'
import { Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress, Container, FormControlLabel, Stack, TextField, Typography } from '@mui/material'
import WhatsApp from '@mui/icons-material/WhatsApp'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

type Checkout = { course: { id: string; title: string; description: string; duration_days: number; price_npr: number; online_terms: string }; paymentQrUrl: string }
const Payment: NextPageWithLayout = () => {
  const router = useRouter()
  const courseId = typeof router.query.courseId === 'string' ? router.query.courseId : ''
  const [checkout, setCheckout] = useState<Checkout | null>(null)
  const [paymentReference, setPaymentReference] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [canPreview, setCanPreview] = useState(false)
  useEffect(() => {
    if (!router.isReady) return
    if (!courseId) { setError('Choose a course to continue.'); setLoading(false); return }
    let cancelled = false
    const loadCheckout = async (): Promise<void> => {
      try {
        const authResponse = await fetch('/api/auth/me')
        if (authResponse.ok) {
          const auth = await authResponse.json()
          const isAdmin = Array.isArray(auth.roles) && auth.roles.some((role: string) => role === 'ADMIN' || role === 'SUPER_ADMIN')
          if (!cancelled && isAdmin) {
            setCanPreview(true)
            await router.replace(`/course?preview=1&courseId=${encodeURIComponent(courseId)}`)
            return
          }
        }
        const response = await fetch('/api/checkout/' + encodeURIComponent(courseId))
        const data = await response.json()
        if (response.status === 401) {
          const next = '/payment?courseId=' + encodeURIComponent(courseId)
          await router.replace('/sign-in?next=' + encodeURIComponent(next))
          return
        }
        if (!response.ok) throw new Error(data.error || 'Checkout could not be loaded.')
        if (!cancelled) setCheckout(data)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Checkout could not be loaded.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadCheckout()
    return () => { cancelled = true }
  }, [router.isReady, courseId])
  const requestApproval = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!checkout || busy || !termsAccepted) return
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/enrollments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId: checkout.course.id, termsAccepted: true, paymentReference: paymentReference.trim() }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Your approval request could not be submitted.')
      setNotice(data.message || 'Payment details received. Your access request is waiting for admin approval.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Your approval request could not be submitted.') }
    finally { setBusy(false) }
  }
  return <>
    <Head><title>Course payment | Hands On AI</title><meta name="robots" content="noindex" /></Head>
    <Box sx={{ minHeight: '70vh', py: { xs: 5, md: 8 }, bgcolor: '#F5F5F7' }}>
      <Container maxWidth="md">
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
          <Button onClick={() => router.back()}>← Back to courses</Button>
          {canPreview && courseId && <Button variant="outlined" href={`/course?preview=1&courseId=${encodeURIComponent(courseId)}`} sx={{ borderRadius: 99 }}>Skip payment · preview as student</Button>}
        </Stack>
        <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>SECURE YOUR PLACE</Typography>
        <Typography component="h1" sx={{ fontSize: { xs: 34, md: 44 }, fontWeight: 700, letterSpacing: '-.04em', mb: 2 }}>Course payment</Typography>
        {loading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 9 }}><CircularProgress /></Box> : notice ? <Card elevation={0} sx={{ borderRadius: 4, border: '1px solid #E8DDCB' }}><CardContent sx={{ p: { xs: 3, md: 4 } }}><Alert severity="success">{notice}</Alert><Typography color="text.secondary" sx={{ mt: 2 }}>We’ll review your payment reference and course eligibility. You can check your approval status in your profile.</Typography><Button href="/profile" variant="contained" sx={{ mt: 2 }}>Go to my profile</Button></CardContent></Card> : checkout ? <>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}<Stack direction="row" spacing={1} sx={{ mt: 1 }}><Button href="/profile" size="small">Open profile</Button><Button component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" size="small" startIcon={<WhatsApp />}>Contact us</Button></Stack></Alert>}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.15fr) minmax(280px,.85fr)' }, gap: 2 }}>
            <Card elevation={0} sx={{ borderRadius: 4, border: '1px solid #E8DDCB' }}><CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
              <Typography variant="overline" color="secondary.dark">{checkout.course.duration_days}-DAY ONLINE COURSE</Typography>
              <Typography variant="h5" fontWeight={700}>{checkout.course.title}</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>{checkout.course.description}</Typography>
              <Box sx={{ my: 2, p: 2, borderRadius: 3, bgcolor: '#F7F4ED', textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">Amount due</Typography>
                <Typography sx={{ fontSize: 32, fontWeight: 750, color: 'primary.main' }}>NPR {Number(checkout.course.price_npr).toLocaleString('en-NP')}</Typography>
                <Typography variant="caption" color="text.secondary">Scan the QR using your payment app.</Typography>
                <Box component="img" src={checkout.paymentQrUrl} alt="Course payment QR code" sx={{ display: 'block', width: 'min(100%, 260px)', aspectRatio: '1', objectFit: 'contain', bgcolor: 'white', borderRadius: 2, mx: 'auto', mt: 1.5 }} />
              </Box>
              <Button component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" startIcon={<WhatsApp />} sx={{ fontWeight: 700 }}>Questions? WhatsApp +977 9761806844</Button>
            </CardContent></Card>
            <Card component="form" onSubmit={requestApproval} elevation={0} sx={{ borderRadius: 4, border: '1px solid #E8DDCB' }}><CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
              <Typography variant="h6" fontWeight={700}>Request course approval</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: .5, mb: 2 }}>After paying, enter the transaction reference shown by your payment app. An administrator will verify it before granting access.</Typography>
              <TextField fullWidth required label="Payment transaction reference" value={paymentReference} onChange={e => setPaymentReference(e.target.value)} inputProps={{ minLength: 3, maxLength: 100 }} helperText="Use the reference or transaction ID from your payment receipt." />
              <Box sx={{ mt: 2, p: 2, maxHeight: 230, overflowY: 'auto', border: '1px solid #E8DDCB', borderRadius: 2, bgcolor: '#FCFBF8' }}>
                <Typography fontWeight={700} sx={{ mb: 1 }}>Terms and conditions</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{checkout.course.online_terms}</Typography>
              </Box>
              <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={termsAccepted} onChange={event => setTermsAccepted(event.target.checked)} />} label="I have read and agree to these terms." />
              <Button type="submit" fullWidth variant="contained" size="large" disabled={busy || !termsAccepted || paymentReference.trim().length < 3} sx={{ mt: 1.5, py: 1.25, borderRadius: 99 }}>{busy ? 'Sending request…' : 'Confirm payment & request approval'}</Button>
            </CardContent></Card>
          </Box>
        </> : <Alert severity="error">{error || 'Course checkout is unavailable.'}</Alert>}
      </Container>
    </Box>
  </>
}
Payment.getLayout = page => <MainLayout>{page}</MainLayout>
export default Payment
