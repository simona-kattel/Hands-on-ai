import React, { useEffect, useState } from 'react'
import Head from 'next/head'
import Image from 'next/image'
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Container, Stack, Typography } from '@mui/material'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import SchoolRounded from '@mui/icons-material/SchoolRounded'
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

type Row = Record<string, any>
const related = (value: any): any => Array.isArray(value) ? value[0] : value

const Profile: NextPageWithLayout = () => {
  const router = useRouter()
  const [profile, setProfile] = useState<Row | null>(null)
  const [courses, setCourses] = useState<Row[]>([])
  const [enrollments, setEnrollments] = useState<Row[]>([])
  const [requests, setRequests] = useState<Row[]>([])
  const [certificates, setCertificates] = useState<Row[]>([])
  const [section, setSection] = useState<'courses' | 'certificates'>('courses')
  const [loading, setLoading] = useState(true)
  const [busyCourse, setBusyCourse] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = async (): Promise<void> => {
    setLoading(true); setError('')
    try {
      const me = await fetch('/api/auth/me')
      if (!me.ok) { await router.replace(`/sign-in?next=${encodeURIComponent('/profile')}`); return }
      const user = await me.json()
      setProfile(user.profile || user.user)
      const responses = await Promise.all([fetch('/api/enrollments'), fetch('/api/certificates'), fetch('/api/courses')])
      const payloads = await Promise.all(responses.map(response => response.json()))
      const failed = responses.findIndex(response => !response.ok)
      if (failed >= 0) throw new Error(payloads[failed].error || 'Your learning profile could not be loaded.')
      setEnrollments(payloads[0].enrollments || []); setRequests(payloads[0].requests || [])
      setCertificates(payloads[1].certificates || []); setCourses(payloads[2].courses || [])
    } catch (err) { setError(err instanceof Error ? err.message : 'Your learning profile could not be loaded.') }
    finally { setLoading(false) }
  }
  useEffect(() => {
    if (!router.isReady) return
    setSection(router.asPath.endsWith('#certificates') ? 'certificates' : 'courses')
    void load()
  }, [router.isReady, router.asPath])

  const requestAccess = async (courseId: string): Promise<void> => {
    setBusyCourse(courseId); setError(''); setNotice('')
    try {
      const response = await fetch('/api/enrollments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Your access request could not be sent.')
      setNotice(data.message || 'Request sent. An administrator will review your eligibility.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Your access request could not be sent.') }
    finally { setBusyCourse('') }
  }
  const signOut = async (): Promise<void> => { await fetch('/api/auth/logout', { method: 'POST' }); await router.replace('/') }
  const requestFor = (courseId: string): Row | undefined => requests.find(request => request.course_id === courseId)
  const hasAccess = (courseId: string): boolean => enrollments.some(enrollment => enrollment.course_id === courseId && ['ACTIVE', 'COMPLETED'].includes(enrollment.enrollment_status))

  return <>
    <Head><title>Your learning | Hands On AI</title><meta name="robots" content="noindex" /></Head>
    <Box sx={{ minHeight: '70vh', bgcolor: '#F5F5F7', pb: { xs: 7, md: 10 } }}>
      <Box sx={{ py: { xs: 5, md: 7 }, color: 'white', background: 'linear-gradient(120deg,#172840,#294964 65%,#527c80)' }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: '#E8CBA7', letterSpacing: 2 }}>YOUR LEARNING SPACE</Typography><Typography component="h1" sx={{ fontSize: { xs: 34, md: 48 }, letterSpacing: '-.04em', fontWeight: 700 }}>Hello{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}.</Typography><Typography sx={{ opacity: .78, mt: .5 }}>Your courses, online class links, assessments, and certificates.</Typography></Container></Box>
      <Container maxWidth="lg" sx={{ mt: 3 }}>
        <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1 }}><Button size="small" onClick={() => void signOut()}>Sign out</Button></Stack>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}{notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}
        <Stack direction="row" spacing={1} sx={{ mb: 2.5 }}><Button onClick={() => setSection('courses')} variant={section === 'courses' ? 'contained' : 'outlined'} startIcon={<SchoolRounded />}>My courses</Button><Button onClick={() => setSection('certificates')} variant={section === 'certificates' ? 'contained' : 'outlined'} startIcon={<EmojiEventsRounded />}>Certificates</Button></Stack>
        {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : section === 'courses' ? <>
          <Typography variant="h5" fontWeight={700} sx={{ mb: 1.5 }}>Your enrollments</Typography>
          {enrollments.length ? <Stack spacing={1.5} sx={{ mb: 4 }}>{enrollments.map(enrollment => {
            const course = related(enrollment.courses) || {}
            const online = enrollment.enrollment_type === 'ONLINE'
            return <Card key={enrollment.id} elevation={0} sx={{ border: '1px solid #E8DDCB', borderRadius: 3 }}><CardContent>
              <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={2}>
                <Box><Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap"><Typography variant="h6" fontWeight={700}>{course.title || 'Course'}</Typography><Chip size="small" label={online ? 'Online class' : 'Physical class'} color={online ? 'secondary' : 'default'} /><Chip size="small" label={enrollment.enrollment_status} color={enrollment.enrollment_status === 'COMPLETED' ? 'success' : 'primary'} /></Stack><Typography color="text.secondary" variant="body2" sx={{ mt: .5 }}>{course.duration_days}-day course · Joined {enrollment.enrolled_at ? new Date(enrollment.enrolled_at).toLocaleDateString() : '—'}</Typography></Box>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {online && <Button component="a" href={`/course?courseId=${encodeURIComponent(course.id || enrollment.course_id)}`} variant="outlined">Learning materials</Button>}
                  {online && (enrollment.assessment_unlocked ? <Button component="a" href={`/assessment?courseId=${encodeURIComponent(enrollment.course_id)}`} variant="contained">Final assessment</Button> : <Chip label="Assessment locked" variant="outlined" />)}
                  {online && course.online_class_url && <Button component="a" href={course.online_class_url} target="_blank" rel="noreferrer" endIcon={<ArrowForwardRounded />}>Online class link</Button>}
                </Stack>
              </Stack>
            </CardContent></Card>
          })}</Stack> : <Card elevation={0} sx={{ p: 2.5, mb: 4, border: '1px solid #E8DDCB', borderRadius: 3 }}><Typography color="text.secondary">You don’t have course access yet. Browse the available courses and request online access.</Typography></Card>}

          <Typography variant="h5" fontWeight={700} sx={{ mb: 1.5 }}>Online courses</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2,minmax(0,1fr))' }, gap: 1.5 }}>
            {courses.map(course => {
              const request = requestFor(course.id)
              const active = hasAccess(course.id)
              return <Card key={course.id} elevation={0} sx={{ border: '1px solid #E8DDCB', borderRadius: 3 }}><CardContent><Stack direction="row" spacing={2} alignItems="flex-start"><Box sx={{ width: 68, height: 68, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 2, bgcolor: '#F1EADF', overflow: 'hidden' }}>{course.thumbnail_url ? <Image src={course.thumbnail_url} alt="" width={136} height={136} quality={65} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <SchoolRounded color="action" />}</Box><Box sx={{ flex: 1 }}><Typography fontWeight={700}>{course.title}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{course.duration_days}-day · {course.level || 'Beginner'} · {course.price_npr == null ? 'Contact for price' : `NPR ${Number(course.price_npr).toLocaleString('en-NP')}`}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{course.description}</Typography>
                {active ? <Chip size="small" color="success" label="Access approved" sx={{ mt: 1.5 }} /> : request?.request_status === 'PENDING' ? <Chip size="small" color="warning" label="Waiting for review" sx={{ mt: 1.5 }} /> : <Button size="small" variant="contained" onClick={() => void requestAccess(course.id)} disabled={busyCourse === course.id} sx={{ mt: 1.5 }}>{busyCourse === course.id ? 'Sending…' : request?.request_status === 'REJECTED' ? 'Request again' : 'Request access'}</Button>}
              </Box></Stack></CardContent></Card>
            })}
          </Box>
        </> : <>
          <Typography variant="h5" fontWeight={700} sx={{ mb: 1.5 }}>Your certificates</Typography>
          {certificates.length ? <Stack spacing={1.5}>{certificates.map(certificate => <Card key={certificate.id} elevation={0} sx={{ border: '1px solid #E8DDCB', borderRadius: 3 }}><CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}><Box><Typography fontWeight={700}>{certificate.course_title}</Typography><Typography variant="body2" color="text.secondary">Certificate {certificate.certificate_number} · Score {certificate.score_percentage}% · Issued {new Date(certificate.issued_at).toLocaleDateString()}</Typography></Box>{certificate.file_url && <Button href={certificate.file_url} target="_blank" rel="noreferrer" variant="outlined">Download certificate</Button>}</CardContent></Card>)}</Stack> : <Card elevation={0} sx={{ p: 2.5, border: '1px solid #E8DDCB', borderRadius: 3 }}><Typography color="text.secondary">Certificates you earn will appear here.</Typography></Card>}
        </>}
      </Container>
    </Box>
  </>
}
Profile.getLayout = page => <MainLayout>{page}</MainLayout>
export default Profile
