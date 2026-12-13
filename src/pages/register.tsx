import React, { FormEvent, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { Alert, Box, Button, Container, Paper, Stack, TextField, Typography } from '@mui/material'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

const Register: NextPageWithLayout = () => {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Account could not be created.')
      const next = typeof router.query.next === 'string' ? '&next=' + encodeURIComponent(router.query.next) : ''
      await router.replace('/sign-in?registered=1' + (data.session ? '' : '&verification=1') + next)
    } catch (err) { setError(err instanceof Error ? err.message : 'Account could not be created.') }
    finally { setBusy(false) }
  }
  return <>
    <Head><title>Create account | Hands On AI</title><meta name="robots" content="noindex" /></Head>
    <Box sx={{ py: { xs: 7, md: 11 }, minHeight: '68vh', bgcolor: '#F5F5F7' }}><Container maxWidth="sm">
      <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, borderRadius: 5, border: '1px solid rgba(23,40,64,.08)', boxShadow: '0 22px 60px rgba(23,40,64,.08)' }}>
        <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>ONLINE LEARNING</Typography>
        <Typography component="h1" sx={{ fontSize: { xs: 34, md: 42 }, letterSpacing: '-.04em', fontWeight: 650 }}>Create your account</Typography>
        <Typography color="text.secondary" sx={{ mt: .75, mb: 3 }}>Register for online learning. Course access is granted after an administrator reviews your request.</Typography>
        <Box component="form" onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
          <TextField label="Full name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required inputProps={{ minLength: 2, maxLength: 120 }} />
          <TextField label="Email address" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          <TextField label="Password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required helperText="Use at least eight characters." inputProps={{ minLength: 8, maxLength: 128 }} />
          {error && <Alert severity="error">{error}</Alert>}
          <Button type="submit" disabled={busy} variant="contained" size="large" sx={{ py: 1.3, borderRadius: 99 }}>{busy ? 'Creating account…' : 'Create account'}</Button>
        </Box>
        <Stack alignItems="center" sx={{ mt: 3 }}><Typography variant="body2" color="text.secondary">Already registered? <Link href="/sign-in"><a>Sign in</a></Link></Typography></Stack>
      </Paper>
    </Container></Box>
  </>
}
Register.getLayout = page => <MainLayout>{page}</MainLayout>
export default Register
