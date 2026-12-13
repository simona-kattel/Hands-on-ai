import React, { FormEvent, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { Alert, Box, Button, Container, Paper, Stack, TextField, Typography } from '@mui/material'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

const SignIn: NextPageWithLayout = () => {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const registered = router.query.registered === '1'
  const needsVerification = router.query.verification === '1'
  const registrationHref = typeof router.query.next === 'string' ? '/register?next=' + encodeURIComponent(router.query.next) : '/register'
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not sign in.')
      const requested = typeof router.query.next === 'string' && router.query.next.startsWith('/') && !router.query.next.startsWith('//') ? router.query.next : ''
      const destination = requested || ((data.roles || []).includes('SUPER_ADMIN') ? '/superadmin' : (data.roles || []).includes('ADMIN') ? '/admin' : '/profile')
      await router.replace(destination)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not sign in.') }
    finally { setBusy(false) }
  }
  return <>
    <Head><title>Sign in | Hands On AI</title><meta name="robots" content="noindex" /></Head>
    <Box sx={{ py: { xs: 7, md: 11 }, minHeight: '68vh', background: 'radial-gradient(circle at 82% 20%, rgba(221,190,144,.22), transparent 30%), #F5F5F7' }}><Container maxWidth="sm">
      <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, borderRadius: 5, border: '1px solid rgba(23,40,64,.08)', boxShadow: '0 22px 60px rgba(23,40,64,.08)' }}>
        <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>ONLINE LEARNING</Typography>
        <Typography component="h1" sx={{ fontSize: { xs: 34, md: 42 }, letterSpacing: '-.04em', fontWeight: 650 }}>Welcome back</Typography>
        <Typography color="text.secondary" sx={{ mt: .75, mb: 3 }}>Sign in to continue your online courses, assessments, and certificates. Admin accounts use this sign-in too.</Typography>
        {registered && <Alert severity="success" sx={{ mb: 2 }}>{needsVerification ? 'Your account was created. Verify your email from the message we sent, then sign in to request online course access.' : 'Your account is ready. Sign in, then request access to an online course.'}</Alert>}
        <Box component="form" onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
          <TextField label="Email address" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required fullWidth />
          <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required fullWidth />
          {error && <Alert severity="error">{error}</Alert>}
          <Button type="submit" disabled={busy} variant="contained" size="large" sx={{ py: 1.3, borderRadius: 99 }}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </Box>
        <Stack spacing={1.5} alignItems="center" sx={{ mt: 3 }}>
          <Typography variant="body2" color="text.secondary">New to online learning? <Link href={registrationHref}><a>Create a student account</a></Link></Typography>
          <Typography variant="caption" color="text.secondary">Joining an in-person class? <Link href="/join"><a>Enter your workshop code</a></Link></Typography>
        </Stack>
      </Paper>
    </Container></Box>
  </>
}
SignIn.getLayout = page => <MainLayout>{page}</MainLayout>
export default SignIn
