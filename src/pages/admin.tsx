import React, { useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  MenuItem,
  Stack,
  TextField,
  Tabs,
  Tab,
  Typography,
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import CourseMarketplaceAdmin from '@/components/admin/course-marketplace'

type Row = Record<string, any>
type ApiResult = Record<string, any>
type Session = { user: { id: string; email?: string }; profile?: { full_name?: string }; roles: string[] }
type CourseContent = { course: Row; modules: Row[]; assessment: Row[] }
const parseCsvRows = (source: string): string[][] => {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (char === '"' && quoted && source[i + 1] === '"') { cell += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell.trim()); cell = '' }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[i + 1] === '\n') i++
      row.push(cell.trim()); if (row.some(value => value)) rows.push(row); row = []; cell = ''
    } else cell += char
  }
  row.push(cell.trim()); if (row.some(value => value)) rows.push(row)
  return rows
}
const parseAssessmentImport = (source: string): Row[] => {
  const trimmed = source.trim()
  if (!trimmed) throw new Error('Paste CSV or JSON questions first.')
  let input: any[]
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed)
    input = Array.isArray(parsed) ? parsed : parsed.questions
    if (!Array.isArray(input)) throw new Error('JSON must be an array of questions or an object with a questions array.')
  } else {
    const rows = parseCsvRows(trimmed)
    if (rows.length < 2) throw new Error('CSV needs a header row and at least one question.')
    const headers = rows[0].map(header => header.toLowerCase().replace(/[\s-]+/g, '_'))
    input = rows.slice(1).map(row => Object.fromEntries(headers.map((header, index) => [header, row[index] || ''])))
  }
  const questions = input.map((item, index) => {
    const options = Array.isArray(item.options) ? item.options : item.options ? JSON.parse(String(item.options)) : ['a', 'b', 'c', 'd'].map((letter, i) => item[`option_${letter}`] ?? item[`option${i + 1}`])
    const rawAnswer = item.correct_answer ?? item.correctAnswer ?? item.answer
    const answer = typeof rawAnswer === 'string' && /^[A-D]$/i.test(rawAnswer.trim()) ? rawAnswer.trim().toUpperCase().charCodeAt(0) - 65 : Number(rawAnswer)
    const question = String(item.question_text ?? item.question ?? '').trim()
    if (!question || !Array.isArray(options) || options.length !== 4 || options.some(option => !String(option || '').trim()) || !Number.isInteger(answer) || answer < 0 || answer > 3) throw new Error(`Question ${index + 1} needs text, four options, and a correct answer (0–3 or A–D).`)
    return { question_text: question, options: options.map((option: unknown) => String(option).trim()), correct_answer: answer, explanation: String(item.explanation || ''), question_order: index, is_active: true }
  })
  return questions
}
const sectionGroups = [
  { title: 'DASHBOARD', items: ['Overview'] },
  { title: 'ONLINE COURSES', items: ['Online Courses', 'Online Enrollments', 'Certificates', 'Group Projects'] },
  { title: 'PHYSICAL COURSES', items: ['Physical Courses', 'Course Codes', 'Students'] },
  { title: 'OPERATIONS', items: ['Schools', 'Workshops', 'Bookings', 'Finance'] },
  { title: 'COMMUNICATION', items: ['Questions', 'Feedback', 'Notifications'] },
  { title: 'SYSTEM', items: ['Admin Management'] },
]

export default function AdminPage({ requiredRole = 'ADMIN' }: { requiredRole?: 'ADMIN' | 'SUPER_ADMIN' }): JSX.Element {
  const router = useRouter()
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [section, setSection] = useState(requiredRole === 'SUPER_ADMIN' ? 'Overview' : 'Course Codes'),
    [records, setRecords] = useState<Row[]>([]),
    [analytics, setAnalytics] = useState<Row | null>(null),
    [search, setSearch] = useState(''),
    [notice, setNotice] = useState('')
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [courseId, setCourseId] = useState(''),
    [courses, setCourses] = useState<Row[]>([]),
    [codeCount, setCodeCount] = useState(1),
    [freshCodes, setFreshCodes] = useState<Row[]>([])
  const [adminInvite, setAdminInvite] = useState({ fullName: '', email: '', password: '' })
  const [editingCourse, setEditingCourse] = useState('')
  const [courseContent, setCourseContent] = useState<CourseContent | null>(null)
  const [courseEditorTab, setCourseEditorTab] = useState(0)
  const [materialModuleIndex, setMaterialModuleIndex] = useState(0)
  const [materialPageIndex, setMaterialPageIndex] = useState(0)
  const [assessmentImportText, setAssessmentImportText] = useState('')
  const [assessmentImportError, setAssessmentImportError] = useState('')
  const [courseDraftExists, setCourseDraftExists] = useState(false)
  const [workshop, setWorkshop] = useState({ schoolId: '', courseId: '', scheduledDate: '' })
  const [schoolRecords, setSchoolRecords] = useState<Row[]>([])
  const [workshopRecords, setWorkshopRecords] = useState<Row[]>([])
  const [school, setSchool] = useState({
      name: '',
      address: '',
      cityDistrict: '',
      contactName: '',
      contactPhone: '',
      contactEmail: '',
    }),
    [payment, setPayment] = useState({
      schoolId: '',
      courseType: '1-Day',
      amount: '',
      status: 'PAID',
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'MANUAL',
    })
  const isSuper = session?.roles.includes('SUPER_ADMIN') || false
  useEffect(() => {
    if (!editingCourse || !courseContent || typeof window === 'undefined') return
    window.localStorage.setItem(`hands-on-ai-course-preview:${editingCourse}`, JSON.stringify(courseContent))
  }, [editingCourse, courseContent])
  const resource: Record<string, string> = {
    Students: 'students',
    Bookings: 'bookings',
    Questions: 'questions',
    Feedback: 'feedback',
    Notifications: 'notifications',
    'Group Projects': 'submissions',
    Schools: 'schools',
    Finance: 'payments',
  }

  const loadSession = async (): Promise<void> => {
    try {
      const r = await fetch('/api/auth/me')
      if (!r.ok) {
        setSession(null)
        return
      }
      const d = await r.json()
      setSession(d)
    } catch {
      setSession(null)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void loadSession()
  }, [])
  const loadSection = async (): Promise<void> => {
    if (!session) return
    setError('')
    try {
      if (section === 'Overview') {
        const analyticsResponse = await fetch('/api/admin?resource=analytics')
        const analyticsData = await analyticsResponse.json()
        if (!analyticsResponse.ok) throw Error(analyticsData.error || 'Dashboard counts could not be loaded.')
        setAnalytics(analyticsData.analytics || {})
        setRecords([{ id: 'overview', payments: [], notifications: [] }])

        const optionalResources = [
          fetch('/api/admin?resource=notifications').then(async (r) => {
            const d = await r.json()
            if (!r.ok) throw Error(d.error || 'Notifications are unavailable.')
            return d.records || []
          }),
          ...(isSuper ? [fetch('/api/admin?resource=payments').then(async (r) => {
            const d = await r.json()
            if (!r.ok) throw Error(d.error || 'Finance records are unavailable.')
            return d.records || []
          })] : []),
        ]
        const optionalData = await Promise.allSettled(optionalResources)
        const notifications = optionalData[0].status === 'fulfilled' ? optionalData[0].value : []
        const payments = isSuper && optionalData[1]?.status === 'fulfilled' ? optionalData[1].value : []
        setRecords([{ id: 'overview', notifications, payments }])
        return
      }
      if (section === 'Course Codes') {
        const [c, k, w, s] = await Promise.all([
          fetch('/api/admin/courses').then((r) => r.json()),
          fetch('/api/admin/operations?resource=codes').then(async (r) => {
            const d = await r.json()
            if (!r.ok) throw Error(d.error)
            return d
          }),
          fetch('/api/admin/operations?resource=workshops').then(async(r)=>{const d=await r.json();if(!r.ok)throw Error(d.error);return d}),
          fetch('/api/admin/operations?resource=schools').then(async(r)=>{const d=await r.json();if(!r.ok)throw Error(d.error);return d}),
        ])
        setCourses(c.courses || [])
        setCourseId(c.courses?.[0]?.id || '')
        setRecords(k.records || [])
        setWorkshopRecords(w.records || [])
        setSchoolRecords(s.records || [])
        return
      }
      if (section === 'Online Courses' || section === 'Physical Courses') {
        const d = await fetch('/api/admin/courses').then((r) => r.json())
        setCourses(d.courses || [])
        return
      }
      if (section === 'Online Enrollments') {
        const d = await fetch('/api/admin/online-enrollments').then(async r => { const result = await r.json(); if (!r.ok) throw Error(result.error); return result })
        setRecords(d.requests || [])
        return
      }
      if (section === 'Finance') {
        const [payments, schools] = await Promise.all([
          fetch('/api/admin?resource=payments').then(async (r) => { const d = await r.json(); if (!r.ok) throw Error(d.error); return d }),
          fetch('/api/admin/operations?resource=schools').then(async (r) => { const d = await r.json(); if (!r.ok) throw Error(d.error); return d }),
        ])
        setRecords(payments.records || [])
        setSchoolRecords(schools.records || [])
        return
      }
      if (section === 'Workshops' || section === 'Course Codes') {
        const [w,s,c]=await Promise.all([
          fetch('/api/admin/operations?resource=workshops').then(async(r)=>{const x=await r.json();if(!r.ok)throw Error(x.error);return x}),
          fetch('/api/admin/operations?resource=schools').then(async(r)=>{const x=await r.json();if(!r.ok)throw Error(x.error);return x}),
          fetch('/api/admin/courses').then(async(r)=>{const x=await r.json();if(!r.ok)throw Error(x.error);return x}),
        ])
        setRecords(w.records||[]);setSchoolRecords(s.records||[]);setCourses(c.courses||[])
        return
      }
      if (section === 'Admin Management') {
        const r = await fetch('/api/admin/roles')
        const d = await r.json()
        if (!r.ok) throw Error(d.error)
        setRecords(d.administrators || [])
        return
      }
      const key =
        section === 'Certificates' ? 'certificates' : section === 'Workshops' ? 'workshops' : resource[section]
      if (!key) {
        setRecords([])
        return
      }
      const r = await fetch(`/api/admin?resource=${key}`)
      const d = await r.json()
      if (!r.ok) throw Error(d.error || 'Could not load records')
      setRecords(d.records || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dashboard data could not be loaded.')
    }
  }
  const loadCourseDraft = async (id: string): Promise<void> => {
    const response = await fetch(`/api/admin/courses/draft?courseId=${id}`)
    const data = await response.json()
    if (!response.ok) throw Error(data.error || 'Course could not be loaded.')
    setCourseContent(data.content)
    setCourseEditorTab(0); setMaterialModuleIndex(0); setMaterialPageIndex(0)
    setCourseDraftExists(data.hasDraft)
    setEditingCourse(id)
  }
  const uploadCourseSlide = async (file: File, moduleIndex: number, pageIndex: number): Promise<void> => {
    const isPptx = file.type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' || file.name.toLowerCase().endsWith('.pptx')
    const contentType = isPptx ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : file.type
    if (!['application/pdf', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'].includes(contentType) || file.size > 25 * 1024 * 1024) throw new Error('Choose a PDF or PPTX slide deck under 25 MB.')
    const response = await fetch('/api/admin/courses/material-upload', { method: 'POST', headers: { 'Content-Type': contentType }, body: file })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error || 'Slide upload failed.')
    if (!courseContent) return
    const modules = [...courseContent.modules]
    const pages = [...modules[moduleIndex].module_pages]
    const page = pages[pageIndex]
    pages[pageIndex] = { ...page, content: { ...(page.content || {}), slides: [...(page.content?.slides || []), { name: file.name, type: payload.type, path: payload.path, url: payload.url }] } }
    modules[moduleIndex] = { ...modules[moduleIndex], module_pages: pages }
    setCourseContent({ ...courseContent, modules })
    setNotice(`Added ${file.name} to the lesson. Save the draft to keep it.`)
  }
  const saveCourseDraft = async (): Promise<void> => {
    if (!courseContent) return
    const response = await fetch('/api/admin/courses/draft', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId: editingCourse, content: courseContent }) })
    const data = await response.json()
    if (!response.ok) throw Error(data.error || 'Draft could not be saved.')
    setCourseDraftExists(true)
    setNotice('Draft saved. Students still see the published version.')
  }
  const publishCourseDraft = async (): Promise<void> => {
    await saveCourseDraft()
    const response = await fetch('/api/admin/courses/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId: editingCourse }) })
    const data = await response.json()
    if (!response.ok) throw Error(data.error || 'Course could not be published.')
    setCourseDraftExists(false)
    setNotice('Course changes published.')
  }
  useEffect(() => {
    void loadSection()
  }, [session, section])
  const post = async (url: string, body: Record<string, unknown>, method = 'POST'): Promise<ApiResult> => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json()
    if (!r.ok) throw Error(d.error || 'Request failed')
    return d
  }
  const login = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await post('/api/auth/login', { email, password, role: requiredRole })
      await loadSession()
      await router.replace(requiredRole === 'SUPER_ADMIN' ? '/superadmin' : '/admin')
    } catch (x) {
      setError(x instanceof Error ? x.message : 'Sign in failed')
    } finally {
      setBusy(false)
    }
  }
  const logout = async (): Promise<void> => {
    await fetch('/api/auth/logout', { method: 'POST' })
    setSession(null)
    setRecords([])
  }
  const run = async (fn: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
      setNotice('Changes saved.')
      await loadSection()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not complete the request.')
    } finally {
      setBusy(false)
    }
  }
  const filtered = useMemo(
    () => records.filter((r) => JSON.stringify(r).toLowerCase().includes(search.toLowerCase())),
    [records, search]
  )
  if (loading)
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress />
      </Box>
    )
  if (!session)
    return (
      <>
        <Head>
          <title>{requiredRole === 'SUPER_ADMIN' ? 'Superadmin' : 'Admin'} · Hands On AI</title>
        </Head>
        <Container maxWidth="sm" sx={{ py: 10 }}>
          <Card sx={{ borderRadius: 4 }}>
            <CardContent sx={{ p: 4 }}>
              <Typography variant="overline" color="secondary.dark">
                HANDS ON AI
              </Typography>
              <Typography variant="h4" fontWeight={700} mb={1}>
                Admin sign in
              </Typography>
              <Typography color="text.secondary" mb={3}>
                Use an authorized administrator account.
              </Typography>
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}
              <Box component="form" onSubmit={login} sx={{ display: 'grid', gap: 2 }}>
                <TextField
                  label="Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <TextField
                  label="Password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button variant="contained" type="submit" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              </Box>
              <Button href="/join" sx={{ mt: 1 }}>
                Student account? Register
              </Button>
            </CardContent>
          </Card>
        </Container>
      </>
    )
  if (!session.roles.includes(requiredRole))
    return (
      <Container sx={{ py: 10 }}>
        <Alert severity="error">This account does not have administrator access.</Alert>
        <Button onClick={logout}>Sign out</Button>
      </Container>
    )
  const visibleSectionGroups = sectionGroups.map(group => ({
    ...group,
    items: group.items.filter(item => (requiredRole === 'SUPER_ADMIN' || !['Overview', 'Finance', 'Admin Management'].includes(item)) && (item !== 'Admin Management' || isSuper)),
  })).filter(group => group.items.length > 0)
  const materialTarget = courseContent?.modules?.[materialModuleIndex]?.module_pages?.[materialPageIndex]
  const summary = (key: string): number | string => {
    const v = analytics?.[key]
    return typeof v === 'number' ? v : typeof v === 'string' ? v : '—'
  }
  const cards =
    section === 'Overview'
      ? [
          ['Registered students', summary('active_enrollments')],
          ['Active enrollments', summary('active_enrollments')],
          ['1-Day enrollments', summary('one_day_enrollments')],
          ['3-Day enrollments', summary('three_day_enrollments')],
          ['Completed courses', summary('completed_enrollments')],
          ['Certificates issued', summary('certificates_issued')],
          ['Pending bookings', summary('pending_bookings')],
          ['Feedback received', summary('total_feedback')],
          ['Unanswered questions', summary('unanswered_questions')],
          [
            'Schools visited',
            summary('school_visits'),
          ],
          ['Workshops completed', summary('completed_workshops')],
          ['Workshops in progress', summary('active_workshops')],
          ['Total workshops', summary('total_workshops')],
          ['Booking requests', summary('booking_requests')],
          ...(isSuper ? [[
            'Verified revenue',
            (records[0]?.payments || [])
              .filter((p: Row) => p.status === 'PAID')
              .reduce((n: number, p: Row) => n + Number(p.amount || 0), 0)
              .toLocaleString(),
          ]] : []),
          ['New notifications', (records[0]?.notifications || []).filter((n: Row) => !n.is_read).length],
        ]
      : []
  const columns: Record<string, string[]> = {
    Students: ['full_name', 'email', 'created_at', 'enrollments', 'quiz_attempts', 'certificates'],
    Bookings: [
      'organization_name',
      'contact_person',
      'email',
      'requested_course',
      'preferred_date',
      'student_count',
      'status',
      'created_at',
    ],
    Questions: ['name', 'email', 'subject', 'question', 'status', 'created_at'],
    Feedback: ['name', 'message', 'rating', 'status', 'created_at'],
    Notifications: ['title', 'message', 'event_type', 'is_read', 'created_at'],
    Schools: ['name', 'address', 'city_district', 'contact_name', 'contact_phone', 'contact_email'],
    Finance: ['school_name', 'student_name', 'course_name', 'amount', 'payment_date', 'status', 'payment_method'],
    'Group Projects': ['project_title', 'project_type', 'submission_status', 'student_name', 'group_name', 'course_name', 'created_at'],
    Certificates: ['certificate_number', 'student_name', 'student_email', 'course_title', 'score_percentage', 'issued_at'],
    'Course Codes': ['code_hint', 'day_number', 'status', 'expires_at', 'redeemed_by', 'created_at'],
  }
  const value = (x: unknown): string => (typeof x === 'object' && x ? JSON.stringify(x) : String(x ?? '—'))
  return (
    <>
      <Head>
        <title>{requiredRole === 'SUPER_ADMIN' ? 'Superadmin' : 'Admin'} · Hands On AI</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <Box sx={{ minHeight: '100vh', bgcolor: '#F7F4ED', display: 'flex' }}>
        <Box
          component="aside"
          sx={{
            width: { xs: 76, md: 250 },
            flexShrink: 0,
            bgcolor: '#14243A',
            color: 'white',
            p: { xs: 1, md: 2 },
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Typography sx={{ fontWeight: 800, fontSize: { xs: 12, md: 18 }, p: 1, mb: 2 }}>{'HANDS ON AI'}</Typography>
          {visibleSectionGroups.map(group => <Box key={group.title} sx={{ mb: 1.25 }}>
            <Typography sx={{ display: { xs: 'none', md: 'block' }, px: 1, pb: .5, color: 'rgba(232,226,214,.55)', fontSize: 10, fontWeight: 800, letterSpacing: 1.2 }}>{group.title}</Typography>
            {group.items.map(s => <Button
              key={s}
              title={s}
              aria-current={section === s ? 'page' : undefined}
              onClick={() => { setSection(s); setSearch('') }}
              sx={{
                justifyContent: { xs: 'center', md: 'flex-start' },
                color: section === s ? '#14243A' : '#E8E2D6',
                bgcolor: section === s ? '#E8D9C2' : 'transparent',
                mb: 0.5,
                minWidth: 0,
                fontSize: { xs: 0, md: 13 },
                '&:hover': { bgcolor: section === s ? '#E8D9C2' : 'rgba(255,255,255,.1)' },
              }}
            >
              <Box component="span" sx={{ display: { xs: 'inline', md: 'none' }, fontSize: 12, fontWeight: 800 }}>{s.slice(0, 2).toUpperCase()}</Box>
              <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>{s}</Box>
            </Button>)}
          </Box>)}
          <Box sx={{ mt: 'auto' }}>
            <Typography sx={{ display: { xs: 'none', md: 'block' }, fontSize: 12, opacity: 0.7, p: 1 }}>
              {session.profile?.full_name || session.user.email}
            </Typography>
            <Button onClick={logout} sx={{ color: 'white' }}>
              Sign out
            </Button>
          </Box>
        </Box>
        <Box component="main" sx={{ flex: 1, minWidth: 0, p: { xs: 2, md: 4 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={3}>
            <Box>
              <Typography variant="overline" color="secondary.dark">
                {requiredRole === 'SUPER_ADMIN' ? 'SUPERADMINISTRATION' : 'ADMINISTRATION'}
              </Typography>
              <Typography variant="h4" sx={{ fontWeight: 750, fontSize: { xs: 26, md: 34 } }}>
                {section}
              </Typography>
            </Box>
            <Chip label={isSuper ? 'SUPER_ADMIN' : 'ADMIN'} color={isSuper ? 'secondary' : 'default'} />
          </Stack>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          {notice && (
            <Alert severity="success" sx={{ mb: 2 }}>
              {notice}
            </Alert>
          )}
      {section === 'Overview' && requiredRole === 'SUPER_ADMIN' && (
            <>
              <Typography color="text.secondary" mb={2}>
                Live counts from the connected Supabase database. Revenue includes PAID records only.
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(165px,1fr))', gap: 1.5, mb: 3 }}>
                {cards.map(([label, val]) => (
                  <Card key={label} elevation={0} sx={{ border: '1px solid #E7DDCD', borderRadius: 3 }}>
                    <CardContent>
                      <Typography color="text.secondary" variant="body2">
                        {label}
                      </Typography>
                      <Typography variant="h4" fontWeight={750}>
                        {val}
                      </Typography>
                    </CardContent>
                  </Card>
                ))}
              </Box>
              <Typography variant="h6" fontWeight={700}>
                Recent activity
              </Typography>
              <Stack spacing={1} mt={1}>
                {(records[0]?.notifications || []).slice(0, 8).map((n: Row) => (
                  <Card key={n.id} elevation={0}>
                    <CardContent>
                      <Typography fontWeight={700}>{n.title}</Typography>
                      <Typography color="text.secondary">
                        {n.message} · {new Date(n.created_at).toLocaleString()}
                      </Typography>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            </>
          )}
          {section === 'Students' && (
            <>
              <TextField
                size="small"
                label="Search name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ mb: 2, width: { xs: '100%', sm: 360 } }}
              />
              {filtered.map((r) => (
                <Card key={r.id} sx={{ mb: 1 }}>
                  <CardContent>
                    <Typography fontWeight={700}>
                      {r.full_name || 'Student'} · {r.email}
                    </Typography>
                    <Typography color="text.secondary">
                      Registered {r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'} ·{' '}
                      {r.enrollments
                        ?.map((x: Row) => `${x.courses?.title || 'Course'} (${x.enrollment_status})`)
                        .join(', ') || 'No enrollment'}{' '}
                      · Latest quiz {r.quiz_attempts?.[0]?.score_percentage ?? '—'}% · Certificates{' '}
                      {r.certificates?.length || 0}
                    </Typography>
                    {r.guest_enrollment && <Typography color="text.secondary" variant="body2">Phone {r.phone} · {r.schools?.name || 'School'} · Cohort {r.workshop_cohorts?.cohort_code || '—'} · Current day {r.enrollments?.[0]?.current_course_day || 1}</Typography>}
                    <Button
                      size="small"
                      onClick={() =>
                        run(async () => {
                          if (r.guest_enrollment) {
                            setNotice(JSON.stringify({ phone: r.phone, school: r.schools?.name, workshop: r.school_workshops?.workshop_type, cohort: r.workshop_cohorts?.cohort_code, enrollment: r.enrollments }))
                            return
                          }
                          const d = await fetch(`/api/admin?resource=student-notes&studentId=${r.id}`).then((x) =>
                            x.json()
                          )
                          if (!d.notes) throw new Error(d.error || 'Student notes are unavailable.')
                          setNotice(JSON.stringify(d.notes))
                        })
                      }
                    >
                      View profile
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </>
          )}
          {section === 'Online Enrollments' && <Stack spacing={1.5}>
            <Typography color="text.secondary" sx={{ mb: 1 }}>Review online course access requests, then unlock each learner’s final assessment when ready.</Typography>
            {records.map((item: Row) => <Card key={item.id} elevation={0} sx={{ border: '1px solid #E7DDCD', borderRadius: 3 }}><CardContent>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2}>
                <Box><Typography fontWeight={700}>{item.student?.full_name || 'Student'} · {item.student?.email || 'No email'}</Typography><Typography color="text.secondary">{item.courses?.title || 'Course'} · Requested {item.requested_at ? new Date(item.requested_at).toLocaleDateString() : '—'} · {item.request_status}</Typography>{item.payment_reference && <Typography variant="body2" sx={{ mt: .5 }}>Payment reference: {item.payment_reference} · Terms accepted {item.accepted_terms_at ? new Date(item.accepted_terms_at).toLocaleString() : '—'}</Typography>}</Box>
                {item.request_status === 'PENDING' && <Stack direction="row" spacing={1}><Button color="error" variant="outlined" onClick={() => run(async () => { const r = await fetch('/api/admin/online-enrollments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: item.id, decision: 'REJECTED' }) }); const d = await r.json(); if (!r.ok) throw Error(d.error); await loadSection(); setNotice('Enrollment request rejected.') })}>Reject</Button><Button color="success" variant="contained" onClick={() => run(async () => { const r = await fetch('/api/admin/online-enrollments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: item.id, decision: 'APPROVED' }) }); const d = await r.json(); if (!r.ok) throw Error(d.error); await loadSection(); setNotice('Online course access approved.') })}>Approve access</Button></Stack>}
                {item.request_status === 'APPROVED' && item.enrollment && <Button variant={item.enrollment.assessment_unlocked ? 'outlined' : 'contained'} color={item.enrollment.assessment_unlocked ? 'warning' : 'success'} onClick={() => run(async () => { const r = await fetch('/api/admin/online-enrollments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enrollmentId: item.enrollment_id, courseId: item.course_id, assessmentUnlocked: !item.enrollment.assessment_unlocked }) }); const d = await r.json(); if (!r.ok) throw Error(d.error); await loadSection(); setNotice(d.enrollment.assessment_unlocked ? 'Final assessment unlocked.' : 'Final assessment locked.') })}>{item.enrollment.assessment_unlocked ? 'Lock assessment' : 'Unlock assessment'}</Button>}
              </Stack>
            </CardContent></Card>)}
            {!records.length && <Card elevation={0} sx={{ p: 3, border: '1px solid #E7DDCD', borderRadius: 3 }}><Typography color="text.secondary">There are no online course requests yet.</Typography></Card>}
          </Stack>}
          {section === 'Schools' && (
            <>
              <Card sx={{ mb: 2 }}>
                <CardContent>
                  <Typography fontWeight={700} mb={1}>
                    Add a school
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 1 }}>
                    {Object.entries(school).map(([k, v]) => (
                      <TextField
                        key={k}
                        size="small"
                        label={k.replace(/[A-Z]/g, ' $&')}
                        value={v}
                        onChange={(e) => setSchool({ ...school, [k]: e.target.value })}
                      />
                    ))}
                  </Box>
                  <Button
                    sx={{ mt: 1 }}
                    variant="contained"
                    onClick={() =>
                      run(async () => {
                        await post('/api/admin/operations?resource=schools', school)
                        setSchool({
                          name: '',
                          address: '',
                          cityDistrict: '',
                          contactName: '',
                          contactPhone: '',
                          contactEmail: '',
                        })
                      })
                    }
                  >
                    Save school
                  </Button>
                  <Button
                    sx={{ mt: 1, ml: 1 }}
                    onClick={() => {
                      const csv = [
                        'id,name,address,city_district,contact_name,contact_phone,contact_email',
                        ...records.map((r) =>
                          [r.id, r.name, r.address, r.city_district, r.contact_name, r.contact_phone, r.contact_email]
                            .map((x) => `"${String(x || '').replaceAll('"', '""')}"`)
                            .join(',')
                        ),
                      ].join('\n')
                      const a = document.createElement('a')
                      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
                      a.download = 'schools.csv'
                      a.click()
                    }}
                  >
                    Export CSV
                  </Button>
                </CardContent>
              </Card>
              {records.map((r) => (
                <Card key={r.id} sx={{ mb: 1 }}>
                  <CardContent>
                    <Typography fontWeight={700}>{r.name}</Typography>
                    <Typography color="text.secondary">
                      {r.city_district} · {r.address} · {r.contact_name} · {r.contact_email}
                    </Typography>
                  </CardContent>
                </Card>
              ))}
            </>
          )}
          {section === 'Finance' && (
            <>
              <Alert severity="info" sx={{ mb: 2 }}>
                Manually maintained payments. Only records marked PAID count as received revenue.
              </Alert>
              <Card sx={{ mb: 2 }}>
                <CardContent>
                  <Typography fontWeight={700} mb={1}>
                    Record payment
                  </Typography>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <TextField select size="small" label="School" value={payment.schoolId} onChange={(e) => setPayment({ ...payment, schoolId: e.target.value })}>
                      {schoolRecords.map((x) => <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>)}
                    </TextField>
                    <TextField
                      select
                      size="small"
                      label="Course"
                      value={payment.courseType}
                      onChange={(e) => setPayment({ ...payment, courseType: e.target.value })}
                    >
                      <MenuItem value="1-Day">1-Day</MenuItem>
                      <MenuItem value="3-Day">3-Day</MenuItem>
                    </TextField>
                    <TextField
                      size="small"
                      label="Amount"
                      type="number"
                      value={payment.amount}
                      onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
                    />
                    <TextField
                      size="small"
                      label="Date"
                      type="date"
                      value={payment.paymentDate}
                      onChange={(e) => setPayment({ ...payment, paymentDate: e.target.value })}
                    />
                    <TextField
                      select
                      size="small"
                      label="Status"
                      value={payment.status}
                      onChange={(e) => setPayment({ ...payment, status: e.target.value })}
                    >
                      {['PENDING', 'PAID', 'PARTIALLY_PAID', 'REFUNDED', 'CANCELLED'].map((s) => (
                        <MenuItem key={s} value={s}>
                          {s}
                        </MenuItem>
                      ))}
                    </TextField>
                    <Button
                      variant="contained"
                      disabled={!payment.amount || !payment.schoolId}
                      onClick={() =>
                        run(async () => {
                          await post('/api/admin/operations?resource=payments', {
                            ...payment,
                            amount: Number(payment.amount),
                          })
                          setPayment({ ...payment, amount: '' })
                        })
                      }
                    >
                      Save
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
              {filtered.map((r) => (
                <Card key={r.id} sx={{ mb: 1 }}>
                  <CardContent>
                    {r.school_name} · {r.student_name} · {r.course_name} · {r.amount} · {r.payment_date || 'No date'} · {r.status} · {r.payment_method}
                  </CardContent>
                </Card>
              ))}
            </>
          )}
      {section === 'Workshops' && (
        <>
          <Card sx={{mb:2}}><CardContent><Typography fontWeight={700} mb={1}>Create school workshop</Typography><Stack direction={{xs:'column',sm:'row'}} spacing={1}>
            <TextField select label="School" value={workshop.schoolId} onChange={e=>setWorkshop({...workshop,schoolId:e.target.value})}>{schoolRecords.map(x=><MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>)}</TextField>
            <TextField select label="Course" value={workshop.courseId} onChange={e=>setWorkshop({...workshop,courseId:e.target.value})}>{courses.filter(x=>x.available_physical!==false).map(x=><MenuItem key={x.id} value={x.id}>{x.title}</MenuItem>)}</TextField>
            <TextField label="Date" type="date" InputLabelProps={{shrink:true}} value={workshop.scheduledDate} onChange={e=>setWorkshop({...workshop,scheduledDate:e.target.value})}/>
            <Button variant="contained" onClick={()=>run(async()=>{const d=await post('/api/admin/operations?resource=workshops',{schoolId:workshop.schoolId,courseId:workshop.courseId,workshopType:courses.find(x=>x.id===workshop.courseId)?.duration_days===1?'1-Day':'3-Day',scheduledDate:workshop.scheduledDate||null,status:'SCHEDULED',studentCount:0});setNotice(`Workshop created · Cohort ${d.cohort?.cohort_code||''}`)})}>Create workshop and cohort</Button>
          </Stack></CardContent></Card>
          {records.map(r=><Card key={r.id} sx={{mb:1}}><CardContent><Typography fontWeight={700}>{r.schools?.name} · {r.courses?.title}</Typography><Stack direction="row" spacing={1} alignItems="center" sx={{my:1}}><Chip size="small" label={r.status==='COMPLETED'?'Completed':r.status==='CANCELLED'?'Cancelled':'Ongoing'} color={r.status==='COMPLETED'?'success':r.status==='CANCELLED'?'default':'primary'}/><Typography>{r.workshop_cohorts?.cohort_code} · {r.scheduled_date||'Date not set'}{r.courses?.duration_days===3 ? ` · Active day ${r.current_day||1}` : ''}</Typography></Stack>{r.status==='SCHEDULED'&&<Button size="small" color="success" disabled={busy} onClick={()=>run(async()=>{await post('/api/admin/operations?resource=workshops',{id:r.id,schoolId:r.school_id,bookingId:r.booking_id,courseId:r.course_id,workshopType:r.workshop_type,scheduledDate:r.scheduled_date,status:'COMPLETED',studentCount:r.student_count,schoolFeedback:r.school_feedback||'',internalNotes:r.internal_notes||''});await loadSection();setNotice('Workshop completed · unused access codes deactivated; history retained')})}>Mark completed</Button>}{r.courses?.duration_days===3 && r.status==='SCHEDULED' && <Stack direction="row" spacing={1} sx={{mt:1}}>{[1,2,3].map(day=><Button key={day} size="small" variant={Number(r.current_day||1)===day?'contained':'outlined'} disabled={busy || day<=Number(r.current_day||1)} onClick={()=>run(async()=>{await post('/api/admin/operations?resource=workshop-day',{workshopId:r.id,day});await loadSection();setNotice(`Workshop day ${day} activated`)})}>Activate Day {day}</Button>)}</Stack>}</CardContent></Card>)}
        </>
      )}
      {section === 'Course Codes' && (
            <>
              <Alert severity="info" sx={{ mb: 2 }}>Each student allocation gets one six-character code for the whole workshop. Codes are stored as SHA-256 hashes and shown only once. The teacher activates the current day from Workshops.</Alert>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} mb={2}>
                <TextField
                  select
                  label="Workshop / cohort"
                  value={workshop.schoolId}
                  onChange={(e) => setWorkshop({ ...workshop, schoolId: e.target.value })}
                  sx={{ minWidth: 240 }}
                >
                  {workshopRecords.map((w) => <MenuItem key={w.id} value={w.id}>{w.schools?.name} · {w.workshop_cohorts?.cohort_code}</MenuItem>)}
                </TextField>
                <TextField
                  select
                  label="Course"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  sx={{ minWidth: 240 }}
                >
                  {courses.filter((c) => c.available_physical !== false).map((c) => (
                    <MenuItem key={c.id} value={c.id}>
                      {c.title}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Student enrollments"
                  type="number"
                  inputProps={{ min: 1, max: 10000 }}
                  value={codeCount}
                  onChange={(e) => setCodeCount(Number(e.target.value))}
                />
                <Button
                  variant="contained"
                  disabled={!courseId || busy}
                  onClick={() =>
                    run(async () => {
                      const d = await post('/api/admin/operations?resource=codes', { courseId, workshopId: workshop.schoolId, count: codeCount })
                      setFreshCodes(d.codes)
                    })
                  }
                >
                  Generate codes
                </Button>
                {freshCodes.length > 0 && (
                  <Button
                    onClick={() => {
                      const csv = ['code', ...freshCodes.map((c) => c.code)].join('\n')
                      const a = document.createElement('a')
                      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
                      a.download = 'course-codes.csv'
                      a.click()
                    }}
                  >
                    Download new codes
                  </Button>
                )}
              </Stack>
              {freshCodes.length > 0 && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  <Typography fontWeight={700}>Save these codes now. Plaintext is not retained.</Typography>
                  {freshCodes.map((c) => (
                    <div key={c.id}>
                      Workshop code: <strong>{c.code}</strong>
                    </div>
                  ))}
                </Alert>
              )}
              {records.map((r) => (
                <Card key={r.id} sx={{ mb: 1 }}>
                  <CardContent>
                    {r.school_workshops?.schools?.name || 'Unassigned school'} · {r.school_workshops?.scheduled_date || 'No date'} · {r.workshop_cohorts?.cohort_code || 'No cohort'} · ••{r.code_hint} · {r.courses?.duration_days}-Day · {r.courses?.title} · {r.status}{' '}
                    {r.status === 'UNUSED' && (
                      <Button
                        size="small"
                        onClick={() =>
                          run(async () => {
                            await post('/api/admin/operations?resource=codes', { id: r.id, action: 'revoke' }, 'PATCH')
                          })
                        }
                      >
                        Revoke
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </>
          )}
          {(section === 'Online Courses' || section === 'Physical Courses') && !editingCourse && <CourseMarketplaceAdmin deliveryMode={section === 'Physical Courses' ? 'PHYSICAL' : 'ONLINE'} onManageCourse={(id) => run(() => loadCourseDraft(id))} />}
          {(section === 'Online Courses' || section === 'Physical Courses') && editingCourse && courseContent && <>
            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              <Button onClick={() => { setEditingCourse(''); setCourseContent(null) }}>← {section}</Button>
              <Button variant="outlined" onClick={() => { const tab=window.open('about:blank','_blank'); void run(async()=>{await saveCourseDraft(); if(tab)tab.location.href=`/course?preview=1&courseId=${encodeURIComponent(editingCourse)}`}) }}>Preview as Student</Button>
              {courseContent.course.duration_days === 1 && <Button color="warning" onClick={() => { if (!window.confirm('Replace the 1-Day editor draft with the current published reference course? Student records and published content will not change.')) return; void run(async () => { await post('/api/admin/courses/draft', { courseId: editingCourse, action: 'restore-published' }); await loadCourseDraft(editingCourse); setNotice('The 1-Day draft now matches its published reference. Student data was not changed.') }) }}>Restore published reference</Button>}
              <Button onClick={() => run(saveCourseDraft)}>Save Draft</Button><Button variant="contained" color="success" onClick={() => run(publishCourseDraft)}>Publish Changes</Button>
              <Chip color={courseDraftExists ? 'warning' : 'success'} label={courseDraftExists ? 'Unpublished changes' : 'Published'} />
            </Stack>
            {<>
              <Tabs value={courseEditorTab} onChange={(_, value) => setCourseEditorTab(value)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2, borderBottom: '1px solid #E8DDCB' }}><Tab label="Course details" /><Tab label="Learning path" /><Tab label="Class material" /><Tab label="Assessment" /></Tabs>
              {courseEditorTab === 0 && <Alert severity="info" sx={{ mb: 1.5 }}>Pricing, thumbnail, format availability, and payment setup are on “Course details & thumbnail” in the course list.</Alert>}
              {courseEditorTab === 0 && <Card sx={{ mb: 2 }}><CardContent><Typography variant="h6">Course details</Typography><TextField fullWidth label="Course name" value={courseContent.course.title} onChange={e => setCourseContent({ ...courseContent, course: { ...courseContent.course, title: e.target.value } })} sx={{ my: 1 }} /><TextField fullWidth multiline label="Description" value={courseContent.course.description} onChange={e => setCourseContent({ ...courseContent, course: { ...courseContent.course, description: e.target.value } })} sx={{ my: 1 }} /><TextField select label="Duration" value={courseContent.course.duration_days} disabled><MenuItem value={1}>1 day</MenuItem><MenuItem value={3}>3 days</MenuItem></TextField><TextField type="number" label="Assessment passing percentage" value={courseContent.course.assessment_config?.passingPercentage ?? 60} onChange={e => setCourseContent({ ...courseContent, course: { ...courseContent.course, assessment_config: { ...(courseContent.course.assessment_config || {}), passingPercentage: Number(e.target.value) } } })} sx={{ ml: 1, width: 220 }} /><TextField fullWidth multiline label="Assessment instructions" value={courseContent.course.assessment_config?.instructions || ''} onChange={e => setCourseContent({ ...courseContent, course: { ...courseContent.course, assessment_config: { ...(courseContent.course.assessment_config || {}), instructions: e.target.value } } })} sx={{ mt: 1 }} /></CardContent></Card>}
              {courseEditorTab === 1 && <>
              <Stack direction="row" justifyContent="space-between" alignItems="center"><Box><Typography variant="h5">Learning path</Typography><Typography variant="body2" color="text.secondary">Paste lesson text as MDX / Markdown. Add activities as separate pages.</Typography></Box><Button onClick={() => setCourseContent({ ...courseContent, modules: [...courseContent.modules, { title: 'New module', description: '', module_order: courseContent.modules.length, day_number: 1, module_pages: [] }] })}>Add module</Button></Stack>
              {Array.from({ length: courseContent.course.duration_days }, (_, dayIndex) => { const dayNumber = dayIndex + 1; const dayModules = courseContent.modules.map((m, i) => ({ m, i })).filter(({ m, i }) => Number(m.day_number || Math.min(3, Math.max(1, Math.floor(i / 5) + 1))) === dayNumber); return <Accordion key={dayNumber} defaultExpanded={dayNumber === 1} sx={{ my: 1, borderRadius: 2, '&:before': { display: 'none' } }}><AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography fontWeight={700}>Day {dayNumber} · {dayModules.length} modules</Typography></AccordionSummary><AccordionDetails><Stack spacing={1.5}>{dayModules.map(({ m, i }) => <Card key={m.id || i} variant="outlined"><CardContent><Stack direction="row" spacing={1}><TextField fullWidth label={`Module ${i + 1} title`} value={m.title} onChange={e => { const modules = [...courseContent.modules]; modules[i] = { ...m, title: e.target.value }; setCourseContent({ ...courseContent, modules }) }} /><TextField select label="Course day" value={m.day_number || Math.min(3,Math.max(1,Math.floor(i/5)+1))} onChange={e=>{const modules=[...courseContent.modules];modules[i]={...m,day_number:Number(e.target.value)};setCourseContent({...courseContent,modules})}}><MenuItem value={1}>Day 1</MenuItem>{courseContent.course.duration_days===3&&<><MenuItem value={2}>Day 2</MenuItem><MenuItem value={3}>Day 3</MenuItem></>}</TextField><Button disabled={!i} onClick={() => { const modules = [...courseContent.modules]; [modules[i - 1], modules[i]] = [modules[i], modules[i - 1]]; setCourseContent({ ...courseContent, modules }) }}>↑</Button><Button disabled={i === courseContent.modules.length - 1} onClick={() => { const modules = [...courseContent.modules]; [modules[i + 1], modules[i]] = [modules[i], modules[i + 1]]; setCourseContent({ ...courseContent, modules }) }}>↓</Button><Button color="error" onClick={() => setCourseContent({ ...courseContent, modules: courseContent.modules.filter((_, j) => j !== i) })}>Delete</Button></Stack><TextField fullWidth multiline label="Module introduction and learning objectives" value={m.description || ''} onChange={e => { const modules = [...courseContent.modules]; modules[i] = { ...m, description: e.target.value }; setCourseContent({ ...courseContent, modules }) }} sx={{ mt: 1 }} />
                <Stack direction="row" justifyContent="space-between" sx={{ mt: 2 }}><Typography fontWeight={700}>Pages</Typography><Button size="small" onClick={() => { const modules = [...courseContent.modules]; modules[i] = { ...m, module_pages: [...(m.module_pages || []), { title: 'New page', page_type: 'EXPLANATION', content: { body: '' }, page_order: (m.module_pages || []).length, is_required: true }] }; setCourseContent({ ...courseContent, modules }) }}>Add page</Button></Stack>
                {(m.module_pages || []).map((p: Row, j: number) => <Accordion key={p.id || j} variant="outlined" sx={{ my: 1, '&:before': { display: 'none' } }}><AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography fontWeight={600}>Page {j + 1}: {p.title} · {p.page_type}</Typography></AccordionSummary><AccordionDetails><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 200px auto auto auto' }, gap: 1, my: 1 }}><TextField label="Page title" value={p.title} onChange={e => { const modules = [...courseContent.modules]; const pages = [...m.module_pages]; pages[j] = { ...p, title: e.target.value }; modules[i] = { ...m, module_pages: pages }; setCourseContent({ ...courseContent, modules }) }} /><TextField select label="Activity type" value={p.page_type} onChange={e => { const modules = [...courseContent.modules]; const pages = [...m.module_pages]; pages[j] = { ...p, page_type: e.target.value }; modules[i] = { ...m, module_pages: pages }; setCourseContent({ ...courseContent, modules }) }}>{['INTRODUCTION','EXPLANATION','MCQ','IMAGE_SELECTION','FILL_BLANKS','MATCHING','DISCUSSION','PRACTICAL_ACTIVITY','NOTES','GROUP_PLANNING','GROUP_SUBMISSION'].map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField><Button disabled={!j} onClick={() => { const modules=[...courseContent.modules]; const pages=[...m.module_pages]; [pages[j-1],pages[j]]=[pages[j],pages[j-1]]; modules[i]={...m,module_pages:pages}; setCourseContent({...courseContent,modules}) }}>↑</Button><Button disabled={j===m.module_pages.length-1} onClick={() => { const modules=[...courseContent.modules]; const pages=[...m.module_pages]; [pages[j+1],pages[j]]=[pages[j],pages[j+1]]; modules[i]={...m,module_pages:pages}; setCourseContent({...courseContent,modules}) }}>↓</Button><Button color="error" onClick={() => { const modules = [...courseContent.modules]; modules[i] = { ...m, module_pages: m.module_pages.filter((_: Row, k: number) => k !== j) }; setCourseContent({ ...courseContent, modules }) }}>Delete page</Button>{['INTRODUCTION','EXPLANATION'].includes(p.page_type) ? <TextField fullWidth multiline minRows={8} label="Lesson content (MDX / Markdown)" helperText="Headings, paragraphs, lists, bold, italics, inline code, and links are supported." placeholder={"# Lesson title\n\nPaste lesson content here…"} value={p.content?.mdx ?? p.content?.body ?? ''} onChange={e => { const modules = [...courseContent.modules]; const pages = [...m.module_pages]; pages[j] = { ...p, content: { ...(p.content || {}), mdx: e.target.value } }; modules[i] = { ...m, module_pages: pages }; setCourseContent({ ...courseContent, modules }) }} sx={{ gridColumn: '1 / -1' }} /> : <TextField fullWidth multiline minRows={5} label="Activity content (JSON)" helperText={p.page_type === 'FILL_BLANKS' ? '{ "question": "AI learns from ___", "correctAnswers": ["patterns"], "explanation": "..." }' : undefined} value={JSON.stringify(p.content || {}, null, 2)} onChange={e => { try { const content = JSON.parse(e.target.value); const modules = [...courseContent.modules]; const pages = [...m.module_pages]; pages[j] = { ...p, content }; modules[i] = { ...m, module_pages: pages }; setCourseContent({ ...courseContent, modules }) } catch { /* Keep last valid JSON until the edit is valid. */ } }} sx={{ gridColumn: '1 / -1' }} />}</Box></AccordionDetails></Accordion>)}
               </CardContent></Card>)}</Stack></AccordionDetails></Accordion> })}
              </>}
              {courseEditorTab === 2 && <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Typography variant="h6" fontWeight={700}>Class material</Typography><Typography color="text.secondary" sx={{ mt: .5, mb: 2 }}>Add a PDF or PowerPoint deck to a lesson. Students will see it inside that lesson after they join the class.</Typography><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}><TextField select fullWidth label="Course day and module" value={materialModuleIndex} onChange={event => { setMaterialModuleIndex(Number(event.target.value)); setMaterialPageIndex(0) }}>{courseContent.modules.map((module, index) => <MenuItem key={module.id || index} value={index}>Day {module.day_number || 1} · {module.title || `Module ${index + 1}`}</MenuItem>)}</TextField><TextField select fullWidth label="Lesson" value={materialPageIndex} onChange={event => setMaterialPageIndex(Number(event.target.value))} disabled={!courseContent.modules[materialModuleIndex]?.module_pages?.length}>{(courseContent.modules[materialModuleIndex]?.module_pages || []).map((page: Row, index: number) => <MenuItem key={page.id || index} value={index}>{page.title || `Lesson ${index + 1}`}</MenuItem>)}</TextField></Stack>{!materialTarget ? <Alert severity="info" sx={{ mt: 2 }}>Add a lesson in Learning path first, then select it here.</Alert> : <><Button component="label" variant="contained" sx={{ mt: 2 }}>Upload slides<input hidden type="file" accept="application/pdf,.pdf,.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadCourseSlide(file, materialModuleIndex, materialPageIndex).catch(error => setError(error instanceof Error ? error.message : 'Slide upload failed.')); event.currentTarget.value = '' }} /></Button><Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>PDF or PPTX · up to 25 MB</Typography><Stack spacing={1} sx={{ mt: 2 }}>{(materialTarget.content?.slides || []).map((slide: Row, index: number) => <Card key={slide.path || index} variant="outlined"><CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Box sx={{ flex: 1, minWidth: 0 }}><Typography fontWeight={700} noWrap>{slide.name || `Slide deck ${index + 1}`}</Typography><Typography variant="caption" color="text.secondary">{String(slide.type || slide.name?.split('.').pop() || 'pdf').toUpperCase()}</Typography></Box><Button size="small" href={slide.url} target="_blank" rel="noreferrer">Preview</Button><Button size="small" color="error" onClick={() => { const modules = [...courseContent.modules]; const pages = [...modules[materialModuleIndex].module_pages]; pages[materialPageIndex] = { ...materialTarget, content: { ...materialTarget.content, slides: materialTarget.content.slides.filter((_: Row, slideIndex: number) => slideIndex !== index) } }; modules[materialModuleIndex] = { ...modules[materialModuleIndex], module_pages: pages }; setCourseContent({ ...courseContent, modules }) }}>Remove</Button></CardContent></Card>)}{!(materialTarget.content?.slides || []).length && <Typography color="text.secondary" sx={{ py: 2 }}>No slides added to this lesson yet.</Typography>}</Stack></>}</CardContent></Card>}
              {courseEditorTab === 3 && <>
              <Typography variant="h5" sx={{ mt: 1 }}>Assessment · {courseContent.assessment.length} questions</Typography>
              <Alert severity="info" sx={{ my: 1.5 }}>Paste a complete MCQ set as CSV or JSON, then replace or append it. Other activity types (image choice and fill in the blanks) can be added as items in Learning path.</Alert>
              <Card variant="outlined" sx={{ my: 1 }}><CardContent><Typography fontWeight={700}>Import multiple choice questions</Typography><Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Paste a JSON array or CSV with headers: question, option_a, option_b, option_c, option_d, correct_answer, explanation. Correct answer can be A–D or 0–3.</Typography><TextField fullWidth multiline minRows={5} label="CSV or JSON questions" value={assessmentImportText} onChange={event => { setAssessmentImportText(event.target.value); setAssessmentImportError('') }} placeholder={'question,option_a,option_b,option_c,option_d,correct_answer,explanation\nWhat is AI?,Learns patterns,Is magic,Only robots,Always correct,A,AI learns patterns from examples.'} /><Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1, flexWrap: 'wrap' }}><Button variant="contained" onClick={() => { try { const imported = parseAssessmentImport(assessmentImportText); setCourseContent({ ...courseContent, assessment: imported.map((question, index) => ({ ...question, question_order: index })) }); setAssessmentImportError(''); setAssessmentImportText('') } catch (error) { setAssessmentImportError(error instanceof Error ? error.message : 'Could not parse the question data.') } }}>Replace questions</Button><Button variant="outlined" onClick={() => { try { const imported = parseAssessmentImport(assessmentImportText); setCourseContent({ ...courseContent, assessment: [...courseContent.assessment, ...imported.map((question, index) => ({ ...question, question_order: courseContent.assessment.length + index }))] }); setAssessmentImportError(''); setAssessmentImportText('') } catch (error) { setAssessmentImportError(error instanceof Error ? error.message : 'Could not parse the question data.') } }}>Append questions</Button>{assessmentImportError && <Typography color="error" variant="body2">{assessmentImportError}</Typography>}</Stack></CardContent></Card>
              {courseContent.assessment.map((q, i) => <Card key={q.id || i} sx={{ my: 1 }}><CardContent><TextField fullWidth label={`Question ${i + 1}`} value={q.question_text} onChange={e => { const assessment = [...courseContent.assessment]; assessment[i] = { ...q, question_text: e.target.value }; setCourseContent({ ...courseContent, assessment }) }} />{(q.options || []).map((o: string, j: number) => <Stack key={j} direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}><TextField fullWidth label={`Option ${j + 1}`} value={o} onChange={e => { const assessment = [...courseContent.assessment]; const options = [...q.options]; options[j] = e.target.value; assessment[i] = { ...q, options }; setCourseContent({ ...courseContent, assessment }) }} /><Button variant={q.correct_answer === j ? 'contained' : 'outlined'} onClick={() => { const assessment = [...courseContent.assessment]; assessment[i] = { ...q, correct_answer: j }; setCourseContent({ ...courseContent, assessment }) }}>Correct</Button></Stack>)}<TextField fullWidth label="Explanation" value={q.explanation || ''} onChange={e => { const assessment = [...courseContent.assessment]; assessment[i] = { ...q, explanation: e.target.value }; setCourseContent({ ...courseContent, assessment }) }} sx={{ mt: 1 }} /><Button color="error" onClick={() => setCourseContent({ ...courseContent, assessment: courseContent.assessment.filter((_, j) => j !== i) })}>Delete question</Button></CardContent></Card>)}<Button sx={{ mt: 1 }} onClick={() => setCourseContent({ ...courseContent, assessment: [...courseContent.assessment, { question_text: '', options: ['', '', '', ''], correct_answer: 0, explanation: '', question_order: courseContent.assessment.length, is_active: true }] })}>Add assessment question</Button>
              </>}
            </>}
          </>}
          {['Bookings', 'Questions', 'Feedback', 'Notifications', 'Group Projects', 'Certificates'].includes(
            section
          ) && (
            <>
              <TextField
                size="small"
                label="Search records"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ mb: 2, width: { xs: '100%', sm: 360 } }}
              />
              {filtered.map((r) => (
                <Card key={r.id} sx={{ mb: 1 }}>
                  <CardContent>
                    <Typography fontWeight={700}>
                      {r.organization_name ||
                        r.name ||
                        r.title ||
                        r.project_title ||
                        r.student_name ||
                        r.event_type ||
                        section}
                    </Typography>
                    <Typography sx={{ whiteSpace: 'pre-wrap', my: 1 }}>
                      {r.question || r.message || r.project_description || r.generated_content || ''}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {columns[section]?.map((k) => `${k.replaceAll('_', ' ')}: ${value(r[k])}`).join(' · ')}
                    </Typography>
                    {section === 'Group Projects' && r.file_path && <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}><Typography variant="body2">Attachment: {String(r.file_path).split('/').pop()}</Typography>{r.file_url && <Button size="small" variant="outlined" href={r.file_url} target="_blank" rel="noreferrer">View attachment</Button>}</Stack>}
                    {section === 'Certificates' && r.file_url && <Button size="small" sx={{ mt: 1 }} variant="outlined" href={r.file_url} target="_blank" rel="noreferrer">Download PDF</Button>}
                    {section === 'Bookings' && (
                      <Stack direction="row" spacing={1} mt={1}>
                        {['NEW', 'CONTACTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].map((s) => (
                          <Button
                            key={s}
                            size="small"
                            onClick={() =>
                              run(async () => {
                                await post('/api/admin?resource=bookings', { id: r.id, status: s }, 'PATCH')
                              })
                            }
                          >
                            {s}
                          </Button>
                        ))}
                      </Stack>
                    )}
                    {section === 'Questions' && (
                      <Stack direction="row" spacing={1} mt={1}>
                        {['IN_PROGRESS', 'ANSWERED'].map((s) => <Button key={s} size="small" disabled={busy || r.status === s} onClick={() => run(async () => { await post('/api/admin?resource=questions', { id: r.id, status: s, answer: r.answer || '' }, 'PATCH'); await loadSection() })}>{s === 'IN_PROGRESS' ? 'Mark pending' : 'Mark answered'}</Button>)}
                      </Stack>
                    )}
                    {section === 'Feedback' && (
                      <Stack direction="row" spacing={1} mt={1}>
                        {['REVIEWED', 'RESOLVED'].map((s) => (
                          <Button
                            key={s}
                            size="small"
                            onClick={() =>
                              run(async () => {
                                await post('/api/admin?resource=feedback', { id: r.id, status: s }, 'PATCH')
                              })
                            }
                          >
                            {s === 'RESOLVED' ? 'Approve on homepage' : 'Review'}
                          </Button>
                        ))}
                      </Stack>
                    )}
                    {section === 'Notifications' && !r.is_read && (
                      <Button
                        size="small"
                        onClick={() =>
                          run(async () => {
                            await post('/api/admin?resource=notification', { id: r.id, isRead: true }, 'PATCH')
                          })
                        }
                      >
                        Mark read
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </>
          )}
          {section === 'Admin Management' && isSuper && (
            <>
              <Typography color="text.secondary" mb={2}>
                Administrator role management. Only a SUPER_ADMIN can load this list.
              </Typography>
              {records.map((r) => (
                <Card key={r.id} sx={{ mb: 1 }}>
                  <CardContent>
                    <Typography fontWeight={700}>{r.profile?.full_name || r.profile?.email || r.user_id}</Typography>
                    <Typography>{r.role}</Typography>
                    {r.role === 'ADMIN' && <Button color="error" onClick={() => run(async () => { await post('/api/admin/roles', { userId: r.user_id, active: !r.account?.is_active }, 'PATCH') })}>{r.account?.is_active ? 'Deactivate administrator' : 'Activate administrator'}</Button>}
                  </CardContent>
                </Card>
              ))}
              <Card sx={{ mb: 2 }}><CardContent><Typography fontWeight={700} mb={1}>Create Admin account</Typography><Stack spacing={1}><TextField label="Full name" value={adminInvite.fullName} onChange={(e) => setAdminInvite({...adminInvite,fullName:e.target.value})}/><TextField label="Email" type="email" value={adminInvite.email} onChange={(e) => setAdminInvite({...adminInvite,email:e.target.value})}/><TextField label="Password" type="password" inputProps={{minLength:8}} value={adminInvite.password} onChange={(e) => setAdminInvite({...adminInvite,password:e.target.value})}/><Button variant="contained" disabled={busy || adminInvite.password.length<8} onClick={() => run(async () => { await post('/api/admin/roles',{...adminInvite}); setAdminInvite({fullName:'',email:'',password:''}) })}>Create Admin</Button></Stack></CardContent></Card>
            </>
          )}
          {section === 'Overview' && (
            <>
              <Divider sx={{ my: 3 }} />
              <Typography variant="body2" color="text.secondary">
                Analytics API provides database totals. Date range charts, custom date filters, and time-series
                aggregation need a follow-up analytics migration.
              </Typography>
            </>
          )}
          {section === 'Schools' && <Button sx={{ display: 'none' }} />}
          <Box sx={{ height: 40 }} />
        </Box>
      </Box>
    </>
  )
}


