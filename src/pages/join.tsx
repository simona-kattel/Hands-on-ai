import React, { FormEvent, useState } from 'react'
import { Alert, Box, Button, Container, Paper, TextField, Typography } from '@mui/material'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

const Join: NextPageWithLayout = (): JSX.Element => {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [accessCode, setAccessCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (loading) return
    if (!/^9[78]\d{8}$/.test(phone)) { setError('Enter a 10-digit Nepal mobile number starting with 97 or 98.'); return }
    setLoading(true); setError('')
    try {
      const response = await fetch('/api/course-codes/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName: name.trim(), email: email.trim(), phone: phone.trim(), code: accessCode.trim() }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'That access code is not valid.')
      sessionStorage.setItem('handsOnAiStudentName', name.trim())
      sessionStorage.setItem('handsOnAiEnrollmentId', data.enrollmentId)
      sessionStorage.setItem('handsOnAiAssignedCourseSlug', data.courseSlug)
      sessionStorage.setItem('handsOnAiCourseDay', String(data.dayNumber))
      router.push('/course')
    } catch (err) { setError(err instanceof Error ? err.message : 'We could not verify your code.') } finally { setLoading(false) }
  }
  return <Box sx={{ py: { xs: 7, md: 11 }, minHeight: '65vh' }}><Container maxWidth="sm"><Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, borderRadius: 4, border: '1px solid #E1E1E6', boxShadow: '0 18px 50px rgba(23,40,64,.06)' }}><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 600, letterSpacing: 2 }}>YOUR AI ADVENTURE STARTS HERE</Typography><Typography component="h1" sx={{ fontSize: { xs: 34, md: 42 }, mb: 1, fontWeight: 600 }}>Join the course</Typography><Typography color="text.secondary" sx={{ mb: 3 }}>Enter your name, Nepal mobile number, and workshop access code. Email is optional. No account or password is needed.</Typography><Box component="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}><TextField label="Student full name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required fullWidth inputProps={{ minLength: 2, maxLength: 120 }} /><TextField label="Student email address (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" fullWidth inputProps={{ maxLength: 254 }} /><TextField label="Student phone number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required fullWidth inputProps={{ inputMode: 'numeric', pattern: '9[78][0-9]{8}', minLength: 10, maxLength: 10 }} error={phone.length > 0 && !/^9[78]\d{8}$/.test(phone)} helperText="Enter 10 digits starting with 97 or 98." /><TextField label="Workshop access code" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} required fullWidth inputProps={{ maxLength: 40, autoCapitalize: 'characters' }} />{error && <Alert severity="error">{error}</Alert>}<Button type="submit" variant="contained" size="large" disabled={loading}>{loading ? 'Checking code…' : 'Join Course'}</Button></Box></Paper></Container></Box>
}
Join.getLayout = (page) => <MainLayout>{page}</MainLayout>
export default Join
