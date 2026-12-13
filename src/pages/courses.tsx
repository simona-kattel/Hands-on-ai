import React, { useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Image from 'next/image'
import { Alert, Box, Button, ButtonBase, Card, CardContent, Chip, CircularProgress, Container, Dialog, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, Rating, Stack, TextField, Typography } from '@mui/material'
import SearchRounded from '@mui/icons-material/SearchRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded'
import SchoolRounded from '@mui/icons-material/SchoolRounded'
import WhatsApp from '@mui/icons-material/WhatsApp'
import CloseRounded from '@mui/icons-material/CloseRounded'
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

type Course = {
  id: string; title: string; slug: string; description: string; duration_days: number; thumbnail_url: string | null
  category: string; level: string; target_audience: string; price_npr: number | null; compare_at_price_npr: number | null
  learning_outcomes: string[]; includes: string[]; prerequisites: string
  available_online: boolean; available_physical: boolean
  average_rating: number; rating_count: number; my_rating: number | null
}

const Courses: NextPageWithLayout = () => {
  const router = useRouter()
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [courseType, setCourseType] = useState<'ONLINE' | 'PHYSICAL'>('PHYSICAL')
  const [ratingBusy, setRatingBusy] = useState<string | null>(null)
  const [ratingMessages, setRatingMessages] = useState<Record<string, string>>({})
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)

  useEffect(() => {
    fetch('/api/courses').then(async response => {
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Courses could not be loaded.')
      setCourses(data.courses || [])
    }).catch(err => setError(err instanceof Error ? err.message : 'Courses could not be loaded.')).finally(() => setLoading(false))
  }, [])

  const visibleCourses = useMemo(() => {
    const query = search.trim().toLowerCase()
    return courses.filter(course => {
      const available = courseType === 'ONLINE' ? course.available_online !== false : course.available_physical !== false
      const matches = !query || [course.title, course.description, course.category, course.level, ...(course.learning_outcomes || [])].join(' ').toLowerCase().includes(query)
      return available && matches
    })
  }, [courses, search, courseType])

  const rateCourse = async (courseId: string, rating: number): Promise<void> => {
    setRatingBusy(courseId)
    setRatingMessages(current => ({ ...current, [courseId]: '' }))
    try {
      const response = await fetch('/api/courses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId, rating }) })
      const data = await response.json()
      if (response.status === 401) {
        await router.push('/sign-in?next=' + encodeURIComponent('/courses'))
        return
      }
      if (!response.ok) throw new Error(data.error || 'Your rating could not be saved.')
      setCourses(current => current.map(course => course.id === courseId ? { ...course, average_rating: data.averageRating, rating_count: data.ratingCount, my_rating: data.myRating } : course))
      setSelectedCourse(current => current?.id === courseId ? { ...current, average_rating: data.averageRating, rating_count: data.ratingCount, my_rating: data.myRating } : current)
      setRatingMessages(current => ({ ...current, [courseId]: 'Thanks for rating!' }))
    } catch (err) {
      setRatingMessages(current => ({ ...current, [courseId]: err instanceof Error ? err.message : 'Your rating could not be saved.' }))
    } finally { setRatingBusy(null) }
  }

  return <>
    <Head><title>Courses | Hands On AI</title><meta name="description" content="Explore practical AI courses for students." /></Head>
    <Box sx={{ bgcolor: '#F5F5F7', minHeight: '70vh', pb: { xs: 6, md: 10 } }}>
      <Container maxWidth="lg" sx={{ pt: { xs: 3, md: 5 } }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} sx={{ mb: 2.5 }}>
          <Stack direction="row" spacing={.5} sx={{ flex: '0 0 auto', p: .5, borderRadius: 99, bgcolor: 'rgba(23,40,64,.07)' }} role="tablist" aria-label="Course type">
            {(['PHYSICAL', 'ONLINE'] as const).map(type => <Button key={type} role="tab" aria-selected={courseType === type} onClick={() => setCourseType(type)} sx={{ minHeight: 42, px: { xs: 2, sm: 2.5 }, borderRadius: 99, color: courseType === type ? 'primary.main' : 'text.secondary', bgcolor: courseType === type ? 'white' : 'transparent', boxShadow: courseType === type ? '0 2px 8px rgba(23,40,64,.1)' : 'none', fontWeight: courseType === type ? 700 : 600 }}>{type === 'PHYSICAL' ? 'Physical courses' : 'Online courses'}</Button>)}
          </Stack>
          <TextField size="medium" placeholder="Search courses" value={search} onChange={event => setSearch(event.target.value)} inputProps={{ 'aria-label': 'Search courses' }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded color="action" /></InputAdornment> }} sx={{ flex: 1, minWidth: 0, bgcolor: 'white', borderRadius: 2 }} />
          <Button component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" aria-label="Contact us on WhatsApp" sx={{ alignSelf: { xs: 'flex-end', md: 'center' }, minWidth: 44, width: 44, height: 44, border: '1px solid rgba(23,40,64,.12)', borderRadius: '50%', color: 'primary.main' }}><WhatsApp /></Button>
        </Stack>

        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
          <Typography variant="body2" color="text.secondary">{visibleCourses.length} {courseType === 'ONLINE' ? 'online' : 'physical'} {visibleCourses.length === 1 ? 'course' : 'courses'}</Typography>
          {search && <Button size="small" onClick={() => setSearch('')}>Clear search</Button>}
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {loading ? <Box sx={{ py: 10, display: 'grid', placeItems: 'center' }}><CircularProgress /><Typography color="text.secondary" sx={{ mt: 2 }}>Loading courses…</Typography></Box>
          : visibleCourses.length ? <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))', lg: 'repeat(3, minmax(0,1fr))' }, gap: { xs: 1.5, md: 2.5 } }}>
            {visibleCourses.map(course => <Card key={course.id} elevation={0} sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: 3.5, border: '1px solid rgba(23,40,64,.08)', bgcolor: 'white', transition: 'transform .22s ease, box-shadow .22s ease', '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 14px 32px rgba(23,40,64,.1)' }, '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } } }}>
              <Box component="button" onClick={() => setSelectedCourse(course)} aria-label={`View details for ${course.title}`} sx={{ position: 'relative', display: 'block', width: '100%', height: { xs: 210, md: 225 }, overflow: 'hidden', border: 0, p: 0, cursor: 'pointer', textAlign: 'left', bgcolor: '#E9E5DE', background: 'linear-gradient(135deg,#E4D8C5,#D7E2E0)' }}>
                {course.thumbnail_url ? <Image src={course.thumbnail_url} alt={`${course.title} course thumbnail`} layout="fill" quality={72} sizes="(max-width: 600px) 100vw, (max-width: 1200px) 50vw, 33vw" style={{ objectFit: 'cover' }} /> : <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', color: 'rgba(23,40,64,.48)' }}><AutoAwesomeRounded sx={{ fontSize: 48 }} /></Box>}
                <Chip label={course.category || 'AI & Technology'} size="small" sx={{ position: 'absolute', top: 12, left: 12, bgcolor: 'rgba(255,255,255,.9)', backdropFilter: 'blur(10px)', fontWeight: 650 }} />
              </Box>
              <CardContent sx={{ p: { xs: 2, md: 2.25 }, display: 'flex', flexDirection: 'column', flex: 1 }}>
                <ButtonBase component="button" onClick={() => setSelectedCourse(course)} aria-label={`Open ${course.title} details`} sx={{ display: 'block', width: '100%', textAlign: 'left', color: 'inherit', borderRadius: 1 }}>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: .5 }}>{course.duration_days} {course.duration_days === 1 ? 'day' : 'days'}{course.level ? ` · ${course.level}` : ''}</Typography>
                  <Typography component="h2" sx={{ fontSize: 22, lineHeight: 1.25, fontWeight: 700, letterSpacing: '-.025em' }}>{course.title}</Typography>
                  <Typography color="text.secondary" sx={{ lineHeight: 1.55, mt: .75, mb: 1, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{course.description}</Typography>
                </ButtonBase>
                <Stack direction="row" alignItems="center" spacing={.75} sx={{ mb: .5 }}>
                  <Rating name={`rating-${course.id}`} value={course.my_rating ?? course.average_rating ?? 0} onChange={(_, value) => { if (value) void rateCourse(course.id, value) }} disabled={ratingBusy === course.id} size="small" aria-label={`Rate ${course.title}`} />
                  <Typography variant="caption" color="text.secondary">{course.rating_count ? `${course.average_rating.toFixed(1)} · ${course.rating_count} ${course.rating_count === 1 ? 'rating' : 'ratings'}` : 'Be the first to rate'}</Typography>
                </Stack>
                {ratingMessages[course.id] && <Typography variant="caption" color={ratingMessages[course.id].startsWith('Thanks') ? 'success.main' : 'error.main'} sx={{ mb: .5 }}>{ratingMessages[course.id]}</Typography>}
                <Box sx={{ mt: 'auto', pt: 1.25, borderTop: '1px solid #EEEAE4' }}>
                  {courseType === 'ONLINE' ? <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 1.25 }}><Typography sx={{ fontSize: 21, fontWeight: 750, color: 'primary.main' }}>{course.price_npr == null ? 'Ask for pricing' : `NPR ${Number(course.price_npr).toLocaleString('en-NP')}`}</Typography>{course.compare_at_price_npr && course.price_npr && course.compare_at_price_npr > course.price_npr && <Typography component="del" variant="body2" color="text.secondary">NPR {Number(course.compare_at_price_npr).toLocaleString('en-NP')}</Typography>}</Stack> : <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>Join with your class access code.</Typography>}
                  <Stack direction="row" spacing={1}>
                    <Button component="a" href={courseType === 'ONLINE' ? '/payment?courseId=' + encodeURIComponent(course.id) : '/join'} fullWidth variant="contained" endIcon={<ArrowForwardRounded />} sx={{ borderRadius: 99, py: 1.1 }}>{courseType === 'ONLINE' ? 'Join now' : 'Join with code'}</Button>
                    <Button component="a" href={'https://wa.me/9779761806844?text=' + encodeURIComponent('Hi! I’m interested in the ' + course.title + ' course.')} target="_blank" rel="noreferrer" aria-label={`Ask about ${course.title} on WhatsApp`} variant="outlined" sx={{ minWidth: 44, px: 0, borderRadius: '50%' }}><WhatsApp fontSize="small" /></Button>
                  </Stack>
                </Box>
              </CardContent>
            </Card>)}
          </Box>
          : <Box sx={{ py: { xs: 7, md: 10 }, textAlign: 'center', border: '1px solid #E8DDCB', borderRadius: 4, bgcolor: 'rgba(255,255,255,.65)' }}><SchoolRounded sx={{ fontSize: 42, color: 'secondary.dark', mb: 1 }} /><Typography variant="h6" fontWeight={700}>{search ? 'No courses found' : `No ${courseType.toLowerCase()} courses yet`}</Typography><Typography color="text.secondary" sx={{ mt: .5 }}>{search ? 'Try another search.' : 'Check back soon for new courses.'}</Typography></Box>}
      </Container>
    </Box>
    <Dialog open={Boolean(selectedCourse)} onClose={() => setSelectedCourse(null)} fullWidth maxWidth="md" scroll="paper">
      {selectedCourse && <>
        <DialogTitle sx={{ pr: 7, pb: 1 }}>
          <Typography variant="overline" color="secondary.dark" sx={{ letterSpacing: 1.3 }}>{selectedCourse.category || 'AI & Technology'} · {selectedCourse.duration_days} {selectedCourse.duration_days === 1 ? 'day' : 'days'}</Typography>
          <Typography component="h2" variant="h4" fontWeight={700} sx={{ letterSpacing: '-.035em' }}>{selectedCourse.title}</Typography>
          <IconButton aria-label="Close course details" onClick={() => setSelectedCourse(null)} sx={{ position: 'absolute', right: 12, top: 12 }}><CloseRounded /></IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ p: { xs: 2, md: 3 } }}>
          {selectedCourse.thumbnail_url && <Box sx={{ position: 'relative', width: '100%', height: { xs: 180, sm: 300 }, mb: 2.5, borderRadius: 3, overflow: 'hidden' }}><Image src={selectedCourse.thumbnail_url} alt={`${selectedCourse.title} course`} layout="fill" sizes="(max-width: 600px) 100vw, 800px" quality={78} style={{ objectFit: 'cover' }} /></Box>}
          <Typography variant="h6" fontWeight={700}>Introduction</Typography>
          <Typography color="text.secondary" sx={{ mt: .5, fontSize: 16, lineHeight: 1.75, whiteSpace: 'pre-line' }}>{selectedCourse.description || 'Course introduction coming soon.'}</Typography>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
            <Rating name={`details-rating-${selectedCourse.id}`} value={selectedCourse.my_rating ?? selectedCourse.average_rating ?? 0} onChange={(_, value) => { if (value) void rateCourse(selectedCourse.id, value) }} disabled={ratingBusy === selectedCourse.id} size="small" aria-label={`Rate ${selectedCourse.title}`} />
            <Typography variant="body2" color="text.secondary">{selectedCourse.rating_count ? `${selectedCourse.average_rating.toFixed(1)} from ${selectedCourse.rating_count} ${selectedCourse.rating_count === 1 ? 'rating' : 'ratings'}` : 'Be the first to rate'}</Typography>
          </Stack>
          {selectedCourse.learning_outcomes?.length > 0 && <Box sx={{ mt: 3 }}><Typography variant="h6" fontWeight={700}>Learning outcomes</Typography><Stack spacing={1} sx={{ mt: 1 }}>{selectedCourse.learning_outcomes.map((outcome, index) => <Stack key={`${outcome}-${index}`} direction="row" spacing={1} alignItems="flex-start"><CheckCircleRounded sx={{ color: '#68877A', fontSize: 19, mt: .25 }} /><Typography sx={{ lineHeight: 1.6 }}>{outcome}</Typography></Stack>)}</Stack></Box>}
          {selectedCourse.includes?.length > 0 && <Box sx={{ mt: 2.5 }}><Typography variant="h6" fontWeight={700}>What’s included</Typography><Typography color="text.secondary" sx={{ mt: .5, lineHeight: 1.7 }}>{selectedCourse.includes.join(' · ')}</Typography></Box>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2.5 }}>
            {selectedCourse.level && <Box><Typography variant="caption" color="text.secondary">LEVEL</Typography><Typography fontWeight={600}>{selectedCourse.level}</Typography></Box>}
            {selectedCourse.target_audience && <Box><Typography variant="caption" color="text.secondary">FOR</Typography><Typography fontWeight={600}>{selectedCourse.target_audience}</Typography></Box>}
            {selectedCourse.prerequisites && <Box><Typography variant="caption" color="text.secondary">PREREQUISITES</Typography><Typography fontWeight={600}>{selectedCourse.prerequisites}</Typography></Box>}
          </Stack>
          <Divider sx={{ my: 2.5 }} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between">
            <Typography sx={{ fontSize: 24, fontWeight: 750, color: 'primary.main' }}>{courseType === 'ONLINE' ? (selectedCourse.price_npr == null ? 'Ask for pricing' : `NPR ${Number(selectedCourse.price_npr).toLocaleString('en-NP')}`) : 'Physical class'}</Typography>
            <Stack direction="row" spacing={1}>
              <Button component="a" href={courseType === 'ONLINE' ? '/payment?courseId=' + encodeURIComponent(selectedCourse.id) : '/join'} variant="contained" endIcon={<ArrowForwardRounded />} sx={{ borderRadius: 99 }}>{courseType === 'ONLINE' ? 'Join now' : 'Join with code'}</Button>
              <Button component="a" href={'https://wa.me/9779761806844?text=' + encodeURIComponent('Hi! I’m interested in the ' + selectedCourse.title + ' course.')} target="_blank" rel="noreferrer" aria-label={`Ask about ${selectedCourse.title} on WhatsApp`} variant="outlined" sx={{ minWidth: 44, px: 0, borderRadius: '50%' }}><WhatsApp fontSize="small" /></Button>
            </Stack>
          </Stack>
        </DialogContent>
      </>}
    </Dialog>
  </>
}

Courses.getLayout = page => <MainLayout>{page}</MainLayout>
export default Courses
