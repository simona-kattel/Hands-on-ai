import React, { useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Container, Stack, TextField, Typography } from '@mui/material'

type Enrollment = {
  id: string
  course_id: string
  enrollment_status: string
  courses?: { title: string; duration_days: number }
}
type Certificate = { id: string; enrollment_id: string; certificate_number: string; course_title: string; issued_at: string; file_url: string | null }

export default function CourseAccessPage(): JSX.Element {
  const [signedIn, setSignedIn] = useState(false),
    [code, setCode] = useState(''),
    [phone, setPhone] = useState(''),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [enrollments, setEnrollments] = useState<Enrollment[]>([]),
    [certificates, setCertificates] = useState<Certificate[]>([])
  useEffect(() => {
    void fetch('/api/auth/me').then(async (r) => {
      if (!r.ok) return
      setSignedIn(true)
      const [d, c] = await Promise.all([fetch('/api/enrollments').then((x) => x.json()), fetch('/api/certificates').then((x) => x.json())])
      setEnrollments(d.enrollments || [])
      setCertificates(c.certificates || [])
    })
  }, [])
  const redeem = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const r = await fetch('/api/course-codes/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, phone }),
      })
      const d = await r.json()
      if (!r.ok) throw Error(d.error)
      setMessage(`Code redeemed. Day ${d.dayNumber} is unlocked.`)
      setCode('')
      const x = await fetch('/api/enrollments').then((v) => v.json())
      setEnrollments(x.enrollments || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Code could not be redeemed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Card sx={{ borderRadius: 4 }}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="overline" color="secondary.dark">
            HANDS ON AI COURSE ACCESS
          </Typography>
          <Typography variant="h4" fontWeight={750} mb={1}>
            Unlock your course
          </Typography>
          {!signedIn ? (
            <>
              <Typography color="text.secondary" mb={2}>
                Sign in to redeem your personal course code.
              </Typography>
              <Button href="/join" variant="contained">
                Sign in or create student account
              </Button>
            </>
          ) : (
            <>
              <Typography color="text.secondary" mb={2}>
                Enter the personal code provided by your instructor. Each code can be used once.
              </Typography>
              {message && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  {message}
                </Alert>
              )}
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box component="form" onSubmit={redeem}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField label="Phone number" required fullWidth value={phone} onChange={(e) => setPhone(e.target.value)} />
                  <TextField
                    label="Course code"
                    required
                    fullWidth
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                  <Button type="submit" variant="contained" disabled={busy}>
                    {busy ? 'Checking…' : 'Redeem'}
                  </Button>
                </Stack>
              </Box>
              <Typography variant="h6" fontWeight={700} mt={4} mb={1}>
                Your enrollments
              </Typography>
              {enrollments.length ? (
                enrollments.map((e) => (
                  <Card key={e.id} variant="outlined" sx={{ mb: 1 }}>
                    <CardContent>
                      <Typography fontWeight={700}>{e.courses?.title}</Typography>
                      <Typography color="text.secondary">
                        {e.enrollment_status} · {e.courses?.duration_days}-Day course
                      </Typography>
                      <Button href={`/course?courseId=${e.course_id}`}>Open course</Button>
                      {certificates.filter((certificate) => certificate.enrollment_id === e.id).map((certificate) => certificate.file_url && <Button key={certificate.id} href={certificate.file_url} target="_blank" rel="noreferrer">Download certificate</Button>)}
                    </CardContent>
                  </Card>
                ))
              ) : (
                <Typography color="text.secondary">No course codes redeemed yet.</Typography>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </Container>
  )
}
