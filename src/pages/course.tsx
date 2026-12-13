import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, Container, Dialog, DialogContent, DialogTitle, IconButton, LinearProgress, MenuItem, Paper, Radio, RadioGroup, FormControlLabel, Stack, TextField, Typography } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import OpenInFullRounded from '@mui/icons-material/OpenInFullRounded'
import MenuBookRounded from '@mui/icons-material/MenuBookRounded'
import SlideshowRounded from '@mui/icons-material/SlideshowRounded'
import AssignmentTurnedInRounded from '@mui/icons-material/AssignmentTurnedInRounded'
import type { GetServerSideProps } from 'next'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'
import { useRouter } from 'next/router'
import { createClient } from '@supabase/supabase-js'

type Page = { id: string; title: string; page_type: string; content: Record<string, any>; is_required: boolean }
type Module = { id: string; title: string; description: string; module_order: number; day_number: number; module_pages: Page[] }
type Question = { id: string; question_text: string; options: string[] }
type CourseData = { course: { id: string; title: string; description: string; duration_days: number; assessment_config?: { passingPercentage?: number; instructions?: string } }; modules: Module[]; assessment: Question[]; enrollmentId: string; currentDay: number; mode?: 'guest' | 'registered'; enrollmentType?: 'ONLINE' | 'PHYSICAL'; assessmentUnlocked?: boolean; student: { full_name: string }; progress: { completed_modules: number[]; responses: Record<string, string>; state: Record<string, any> } }

const shuffledIndexes = (key: string, length: number): number[] => {
  const indexes = Array.from({ length }, (_, index) => index)
  let seed = Array.from(key).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7)
  for (let i = indexes.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const j = seed % (i + 1)
    ;[indexes[i], indexes[j]] = [indexes[j], indexes[i]]
  }
  return indexes
}

const formatBodyParagraphs = (body: unknown): string[] => {
  const text = String(body || '').trim()
  if (!text) return []
  const explicit = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  if (explicit.length > 1) return explicit
  const sentences = text.match(/[^.!?]+[.!?]+(?:[”’"']+)?|[^.!?]+$/g) || [text]
  const paragraphs: string[] = []
  for (let index = 0; index < sentences.length; index += 2) paragraphs.push(sentences.slice(index, index + 2).join(' ').trim())
  return paragraphs
}

const resolveActivityImage = (source: unknown): string => {
  const path = String(source || '')
  if (path.endsWith('/human.png')) return '/images/human.avif'
  if (path.endsWith('/ai.png')) return '/images/ai.jpeg'
  return path
}

const MdxContent = ({ source }: { source: string }): JSX.Element => {
  const renderInline = (text: string): React.ReactNode[] => text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).filter(Boolean).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/)
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>
    if (part.startsWith('`') && part.endsWith('`')) return <Box component="code" key={index} sx={{ px: .5, py: .2, borderRadius: 1, bgcolor: '#F1EEE9', fontFamily: 'monospace' }}>{part.slice(1, -1)}</Box>
    return part
  })
  const blocks = source.trim().split(/\n\s*\n/).filter(Boolean)
  return <Stack spacing={1.5} sx={{ mb: 3 }}>{blocks.map((block, index) => {
    const lines = block.split('\n')
    const heading = lines[0].match(/^(#{1,4})\s+(.+)$/)
    if (heading) return <Typography key={index} component={`h${Math.min(6, heading[1].length + 2)}` as any} variant={heading[1].length < 3 ? 'h6' : 'subtitle1'} fontWeight={700}>{renderInline(heading[2])}</Typography>
    if (lines.every(line => /^\s*[-*]\s+/.test(line))) return <Box component="ul" key={index} sx={{ m: 0, pl: 3 }}>{lines.map((line, item) => <li key={item}><Typography component="span" sx={{ lineHeight: 1.8 }}>{renderInline(line.replace(/^\s*[-*]\s+/, ''))}</Typography></li>)}</Box>
    if (lines.every(line => /^\s*\d+\.\s+/.test(line))) return <Box component="ol" key={index} sx={{ m: 0, pl: 3 }}>{lines.map((line, item) => <li key={item}><Typography component="span" sx={{ lineHeight: 1.8 }}>{renderInline(line.replace(/^\s*\d+\.\s+/, ''))}</Typography></li>)}</Box>
    return <Typography key={index} sx={{ fontSize: { xs: 16, md: 17 }, lineHeight: 1.85 }}>{renderInline(block.replace(/\n/g, ' '))}</Typography>
  })}</Stack>
}

const Course: NextPageWithLayout = (): JSX.Element | null => {
  const router = useRouter()
  const previewMode = router.query.preview === '1'
  const [data, setData] = useState<CourseData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveStatus, setSaveStatus] = useState('Loading course…')
  const [moduleIndex, setModuleIndex] = useState(0)
  const [pageIndex, setPageIndex] = useState(0)
  const [slideIndex, setSlideIndex] = useState(0)
  const [slidesExpanded, setSlidesExpanded] = useState(false)
  const [dashboardSection, setDashboardSection] = useState<'LEARNING' | 'MATERIALS' | 'ASSESSMENT'>('LEARNING')
  const [lessonOpen, setLessonOpen] = useState(false)
  const [responses, setResponses] = useState<Record<string, string>>({})
  const [state, setState] = useState<Record<string, any>>({})
  const [completed, setCompleted] = useState<number[]>([])
  const [quizIndex, setQuizIndex] = useState(0)
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({})
  const [shuffleSeed, setShuffleSeed] = useState('')
  const [result, setResult] = useState<any>(null)
  const [certificateUrl, setCertificateUrl] = useState('')
  const [certificateStatus, setCertificateStatus] = useState('')
  const [matchLeft, setMatchLeft] = useState('')
  const [matchFeedback, setMatchFeedback] = useState('')
  const [groupForm, setGroupForm] = useState({ groupName: '', teamMembers: '', projectType: 'Short story', aiTool: 'ChatGPT', projectIdea: '', description: '', projectTitle: '', generatedContent: '', filePath: '' })
  const [groupStatus, setGroupStatus] = useState('')

  const requestCertificate = useCallback(async (): Promise<void> => {
    if (previewMode || !data) return
    setCertificateStatus('Preparing your certificate…')
    const endpoint = data.mode === 'registered' ? `/api/certificates/${data.enrollmentId}` : '/api/guest/certificates'
    try {
      const response = await fetch(endpoint, { method: 'POST' })
      const payload = await response.json()
      if (!response.ok) { setCertificateStatus(payload.error || 'Certificate is not available yet.'); return }
      setCertificateUrl(payload.url)
      setCertificateStatus('Your certificate is ready to download.')
    } catch { setCertificateStatus('Certificate generation is temporarily unavailable. Try again in a moment.') }
  }, [data, previewMode])

  useEffect(() => {
    if (data && result?.passed && !previewMode && !certificateUrl) void requestCertificate()
  }, [data, result?.passed, previewMode, certificateUrl, requestCertificate])

  useEffect(() => {
    if (!router.isReady) return
    const url = previewMode ? `/api/admin/courses/draft?courseId=${String(router.query.courseId || '')}` : `/api/guest/course${router.query.courseId ? `?courseId=${encodeURIComponent(String(router.query.courseId))}` : ''}`
    fetch(url).then(async r => {
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Course could not load.')
      const draftContent = d.content as CourseData
    const loaded: CourseData = previewMode ? { ...draftContent, modules: (draftContent.modules || []).map((m, mi) => ({ ...m, id: m.id || `draft-module-${mi}`, module_pages: (m.module_pages || []).map((p, pi) => ({ ...p, id: p.id || `draft-page-${mi}-${pi}` })) })), student: { full_name: 'Student Preview' }, enrollmentId: '', currentDay: 3, progress: { completed_modules: [], responses: {}, state: {} }, assessment: (draftContent.assessment || []).map((q, i) => ({ ...q, id: q.id || `draft-question-${i}` })) } : d
      setData(loaded); setResponses(loaded.progress?.responses || {}); setState(loaded.progress?.state || {}); setCompleted(loaded.progress?.completed_modules || [])
      const restored = loaded.progress?.state || {}
      setModuleIndex(Math.min(Number(restored.moduleIndex) || 0, Math.max(0, loaded.modules.length))); setPageIndex(Math.max(0, Number(restored.pageIndex) || 0)); setResult(restored.assessmentResult || null); setQuizAnswers(restored.quizAnswers || {}); setQuizIndex(Math.max(0, Number(restored.quizIndex) || 0)); setShuffleSeed(restored.optionShuffleSeed || Math.random().toString(36).slice(2))
    }).catch(e => setError(e instanceof Error ? e.message : 'Course could not load.'))
  }, [router.isReady, router.query.courseId, previewMode])
  useEffect(() => { setSlideIndex(0) }, [data?.course.id])

  useEffect(() => {
    if (!previewMode || typeof window === 'undefined') return
    const courseId = String(router.query.courseId || '')
    const onDraftChange = (event: StorageEvent): void => {
      if (event.key !== `hands-on-ai-course-preview:${courseId}` || !event.newValue) return
      try {
        const draft = JSON.parse(event.newValue) as CourseData
        setData(current => current ? { ...current, ...draft, modules: (draft.modules || []).map((m, mi) => ({ ...m, id: m.id || `draft-module-${mi}`, module_pages: (m.module_pages || []).map((p, pi) => ({ ...p, id: p.id || `draft-page-${mi}-${pi}` })) })), assessment: (draft.assessment || []).map((q, i) => ({ ...q, id: q.id || `draft-question-${i}` })) } : current)
      } catch { /* Ignore incomplete local storage updates. */ }
    }
    window.addEventListener('storage', onDraftChange)
    return () => window.removeEventListener('storage', onDraftChange)
  }, [previewMode, router.query.courseId])

  const persist = useCallback(async (nextResponses = responses, nextState = state, nextCompleted = completed): Promise<void> => {
    if (!data || previewMode) { setSaveStatus('Preview only · progress is not saved'); return }
    setSaveStatus('Saving…')
    const r = await fetch('/api/guest/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId: data.course.id, completedModules: nextCompleted, responses: nextResponses, state: { ...nextState, moduleIndex, pageIndex, assessmentResult: result, quizAnswers, quizIndex, optionShuffleSeed: shuffleSeed } }) })
    if (!r.ok) throw new Error('Progress could not be saved.')
    setSaveStatus('Progress saved')
  }, [data, responses, state, completed, moduleIndex, pageIndex, result, quizAnswers, quizIndex, shuffleSeed, previewMode])

  useEffect(() => {
    if (!data || previewMode) return
    const timer = window.setTimeout(() => { void persist().catch(() => setSaveStatus('Save failed · use Retry')) }, 500)
    return () => window.clearTimeout(timer)
  }, [data, responses, state, completed, moduleIndex, pageIndex, result, quizAnswers, quizIndex, shuffleSeed, persist, previewMode])

  const module = data?.modules[moduleIndex]
  const page = module?.module_pages?.[pageIndex]
  const content = page?.content || {}
  const responseKey = page?.id || ''
  const answered = Boolean(responseKey && responses[responseKey]?.trim())
  const matched = state[`${responseKey}:matches`] || {}
  const selected = Number(state[`${responseKey}:selection`])
  const answerCorrect = previewMode ? Number.isInteger(selected) && selected === Number(content.correctAnswer) : state[`${responseKey}:correct`] === true
  const revealedCorrectAnswer = previewMode ? Number(content.correctAnswer) : Number(state[`${responseKey}:correctAnswer`])
  const imageComparison = Array.isArray(content.images) && (page?.page_type !== 'IMAGE_SELECTION' || !Array.isArray(content.options) || /human.*ai|ai.*human/i.test(page?.title || ''))
  const requiredComplete = !page?.is_required || (page.page_type === 'MCQ' || page.page_type === 'FILL_BLANKS' || (page.page_type === 'IMAGE_SELECTION' && !imageComparison) ? state[`${responseKey}:answered`] === true && state[`${responseKey}:correct`] === true : page.page_type === 'MATCHING' ? Object.keys(matched).length === (content.pairs as any[] || []).length : page.page_type === 'NOTES' || page.page_type === 'EXPLANATION' || page.page_type === 'INTRODUCTION' ? true : imageComparison ? (page.page_type === 'PRACTICAL_ACTIVITY' ? answered : true) : page.page_type === 'GROUP_PLANNING' ? Boolean(state.groupId && state.groupPlanSubmissionId) : page.page_type === 'GROUP_SUBMISSION' ? Boolean(state[`${responseKey}:submitted`]) : answered)
  const pageTotal = (data?.modules || []).reduce((n, m) => n + m.module_pages.length, 0) + (data?.assessment.length || 0)
  const modulePageCount = (data?.modules || []).reduce((n, m) => n + m.module_pages.length, 0)
  const pageNumber = moduleIndex >= (data?.modules.length || 0) ? modulePageCount + (result ? data?.assessment.length || 0 : Math.min((data?.assessment.length || 0), quizIndex + 1)) : (data?.modules || []).slice(0, moduleIndex).reduce((n, m) => n + m.module_pages.length, 0) + pageIndex + 1
  const progress = pageTotal ? Math.round(pageNumber / pageTotal * 100) : 0
  const options = Array.isArray(content.options) ? content.options as string[] : []
  const blankCount = Number(content.blankCount) || (Array.isArray(content.correctAnswers) ? content.correctAnswers.length : 0)
  const activityOptionOrder = options.length ? shuffledIndexes(`${shuffleSeed}:${responseKey}`, options.length) : []
  const selectActivity = (selection: number): void => {
    if (!page || busy) return
    if (previewMode) {
      setState({ ...state, [`${responseKey}:selection`]: selection, [`${responseKey}:answered`]: true, [`${responseKey}:correct`]: selection === Number(content.correctAnswer), [`${responseKey}:correctAnswer`]: Number(content.correctAnswer), [`${responseKey}:explanation`]: content.explanation || '' })
      return
    }
    setBusy(true)
    void fetch('/api/guest/activity-answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pageId: page.id, selectedAnswer: selection }) }).then(async response => {
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Your answer could not be checked.')
      setState({ ...state, [`${responseKey}:selection`]: selection, [`${responseKey}:answered`]: true, [`${responseKey}:correct`]: payload.correct, [`${responseKey}:correctAnswer`]: payload.correctAnswer, [`${responseKey}:explanation`]: payload.explanation })
    }).catch(e => setError(e instanceof Error ? e.message : 'Your answer could not be checked.')).finally(() => setBusy(false))
  }
  const submitFillBlanks = async (): Promise<void> => {
    if (!page || busy) return
    const answers: string[] = state[`${responseKey}:blankAnswers`] || []
    if (answers.length !== blankCount || answers.some(answer => !answer.trim())) return
    setBusy(true)
    try {
      let correct = false
      let explanation = String(content.explanation || '')
      if (previewMode) {
        const expected = Array.isArray(content.correctAnswers) ? content.correctAnswers : []
        correct = expected.length === answers.length && expected.every((answer: unknown, index: number) => String(answer).trim().toLowerCase().replace(/\s+/g, ' ') === answers[index].trim().toLowerCase().replace(/\s+/g, ' '))
      } else {
        const response = await fetch('/api/guest/activity-answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pageId: page.id, answers }) })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Your answers could not be checked.')
        correct = payload.correct
        explanation = payload.explanation || explanation
      }
      setState(current => ({ ...current, [`${responseKey}:answered`]: true, [`${responseKey}:correct`]: correct, [`${responseKey}:explanation`]: explanation }))
    } catch (error) { setError(error instanceof Error ? error.message : 'Your answers could not be checked.') }
    finally { setBusy(false) }
  }
  const nextPage = async (): Promise<void> => {
    if (!data || !requiredComplete) return
    if (pageIndex < (module?.module_pages.length || 0) - 1) setPageIndex(pageIndex + 1)
    else if (moduleIndex < data.modules.length - 1) { setCompleted(Array.from(new Set([...completed, moduleIndex]))); setModuleIndex(moduleIndex + 1); setPageIndex(0) }
    else { setCompleted(Array.from(new Set([...completed, moduleIndex]))); setModuleIndex(data.modules.length); setPageIndex(0); setLessonOpen(false) }
  }
  const submitAssessment = async (): Promise<void> => {
    if (!data || Object.keys(quizAnswers).length !== data.assessment.length) return
    setBusy(true)
    try {
      if (previewMode) {
        const review = data.assessment.map((q: any) => ({ id: q.id || '', question: q.question_text, options: q.options, selectedAnswer: quizAnswers[q.id], correctAnswer: q.correct_answer, explanation: q.explanation || '' }))
        const correctAnswers = review.filter((q: any) => q.selectedAnswer === q.correctAnswer).length
        const scorePercentage = Math.round(correctAnswers / review.length * 100)
        setResult({ correctAnswers, totalQuestions: review.length, scorePercentage, passed: scorePercentage >= passing, review })
        return
      }
      await persist()
      const r = await fetch('/api/guest/assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId: data.course.id, answers: data.assessment.map(q => ({ questionId: q.id, selectedAnswer: quizAnswers[q.id] })) }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Assessment could not be submitted.')
      setResult(d.result)
    } catch (e) { setError(e instanceof Error ? e.message : 'Assessment could not be submitted.') } finally { setBusy(false) }
  }

  const saveGroupActivity = async (action: 'plan' | 'submit'): Promise<void> => {
    if (!data || !page) return
    if (previewMode) {
      const previewGroupId = state.groupId || 'preview-team'
      setState({ ...state, groupId: previewGroupId, groupPlanSubmissionId: action === 'plan' ? 'preview-plan' : state.groupPlanSubmissionId, [`${page.id}:submitted`]: action === 'submit' })
      setGroupStatus(action === 'plan' ? 'Preview group plan saved locally.' : 'Preview group project submitted locally.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/guest/groups', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId: data.course.id, action, groupId: state.groupId || undefined, submissionId: action === 'plan' ? state.groupPlanSubmissionId : undefined, groupName: groupForm.groupName || 'AI Creators', projectTitle: action === 'plan' ? groupForm.projectIdea || 'Group AI creation plan' : groupForm.projectTitle || 'Group AI creation', projectType: groupForm.projectType, aiTool: groupForm.aiTool, description: action === 'plan' ? `Team members: ${groupForm.teamMembers}\n\nIdea: ${groupForm.projectIdea}\n\nPlan: ${groupForm.description}` : groupForm.description, generatedContent: groupForm.generatedContent, filePath: groupForm.filePath }) })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Group activity could not be saved.')
      setState({ ...state, groupId: payload.groupId, groupPlanSubmissionId: action === 'plan' ? payload.submission.id : state.groupPlanSubmissionId, [`${page.id}:submitted`]: action === 'submit' })
      setGroupStatus(action === 'plan' ? `Group plan saved. Share group ID ${payload.groupId} with teammates.` : 'Your group project was submitted successfully.')
    } catch (e) { setGroupStatus(e instanceof Error ? e.message : 'Group activity could not be saved.') } finally { setBusy(false) }
  }

  const uploadGroupFile = async (file: File): Promise<void> => {
    if (!state.groupId || previewMode) { setGroupStatus('Save or join a group before uploading a file.'); return }
    const response = await fetch('/api/guest/group-upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ groupId: state.groupId, fileName: file.name, contentType: file.type, size: file.size }) })
    const payload = await response.json()
    if (!response.ok) { setGroupStatus(payload.error || 'Upload could not start.'); return }
    const storageUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL as string)
    if (storageUrl.pathname.replace(/\/+$/, '').endsWith('/rest/v1')) storageUrl.pathname = storageUrl.pathname.replace(/\/+$/, '').slice(0, -'/rest/v1'.length) || '/'
    storageUrl.search = ''
    storageUrl.hash = ''
    const client = createClient(storageUrl.toString().replace(/\/$/, ''), (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) as string)
    const uploaded = await client.storage.from('student-submissions').uploadToSignedUrl(payload.path, payload.token, file, { contentType: file.type })
    if (uploaded.error) { setGroupStatus('File upload failed.'); return }
    setGroupForm({ ...groupForm, filePath: payload.path }); setGroupStatus(`Uploaded ${file.name}. Submit the group project to save it.`)
  }

  if (error && !data) return <Container maxWidth="sm" sx={{ py: 8 }}><Alert severity="error">{error}</Alert><Button href="/join" sx={{ mt: 2 }}>Return to Join Now</Button></Container>
  if (!data) return null
  const courseMaterials = data.modules.flatMap(courseModule => courseModule.module_pages.flatMap(coursePage => (Array.isArray(coursePage.content?.slides) ? coursePage.content.slides : []).map((slide: Record<string, any>) => ({ ...slide, moduleTitle: courseModule.title, pageTitle: coursePage.title, dayNumber: courseModule.day_number }))))
  const activeSlide = courseMaterials[slideIndex]
  const activeSlideSource = activeSlide ? (activeSlide.type === 'pptx' || activeSlide.name?.toLowerCase().endsWith('.pptx') ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(activeSlide.url)}` : activeSlide.url) : ''
  const defs = [...(content.pairs as any[] || [])].map((pair, i) => ({ value: pair.right, original: i })).reverse()
  const assessmentQuestion = data.assessment[quizIndex]
  const shuffledQuizOptions = assessmentQuestion ? shuffledIndexes(`${shuffleSeed}:${assessmentQuestion.id}`, assessmentQuestion.options.length) : []
  const passing = Number(data.course.assessment_config?.passingPercentage || 60)
  const dayLabel = module?.day_number ? `Day ${module.day_number}` : ''

  return <Box sx={{ py: { xs: 3, md: 6 }, minHeight: '70vh' }}><Container maxWidth="lg">
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={1} sx={{ mb: 2 }}><Box><Typography variant="overline" color="secondary.dark">HANDS ON AI · LEARNING STUDIO</Typography><Typography component="h1" variant="h4">{previewMode ? 'Student Preview' : `Welcome, ${data.student.full_name}`}</Typography></Box><Chip label={data.course.title} sx={{ alignSelf: { xs: 'flex-start', sm: 'center' }, bgcolor: '#F2E6D3' }} /></Stack>
    <Paper elevation={0} sx={{ p: 2, mb: 1, border: '1px solid #E8DDCB', borderRadius: 3 }}><Stack direction="row" justifyContent="space-between"><Typography fontWeight={600}>{dashboardSection === 'LEARNING' ? lessonOpen ? `${dayLabel}${module?.title ? ` · ${module.title}` : ' · Lesson'}` : 'Course syllabus' : dashboardSection === 'MATERIALS' ? 'Class materials' : 'Assessment'}</Typography><Typography>Course progress · {progress}%</Typography></Stack><LinearProgress variant="determinate" value={progress} sx={{ mt: 1, height: 8, borderRadius: 4 }} /></Paper>
    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}><Typography variant="body2" color={saveStatus.startsWith('Save failed') ? 'error' : 'text.secondary'}>{saveStatus}</Typography>{saveStatus.startsWith('Save failed') && <Button size="small" onClick={() => void persist().catch(() => setSaveStatus('Save failed · use Retry'))}>Retry</Button>}</Stack>
    <Paper elevation={0} sx={{ p: .75, mb: 2.5, borderRadius: 3, border: '1px solid rgba(23,40,64,.09)', bgcolor: 'rgba(255,255,255,.86)' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={.75} role="tablist" aria-label="Course sections">
        {([{ id: 'LEARNING', label: 'Learning path', icon: <MenuBookRounded /> }, { id: 'MATERIALS', label: 'Class materials', icon: <SlideshowRounded /> }, { id: 'ASSESSMENT', label: 'Assessment', icon: <AssignmentTurnedInRounded /> }] as const).map(item => <Button key={item.id} role="tab" aria-selected={dashboardSection === item.id} onClick={() => { setDashboardSection(item.id); if (item.id === 'LEARNING') setLessonOpen(false) }} startIcon={item.icon} sx={{ flex: 1, justifyContent: 'center', minHeight: 48, borderRadius: 2.5, color: dashboardSection === item.id ? 'primary.main' : 'text.secondary', bgcolor: dashboardSection === item.id ? '#F3F0EB' : 'transparent', fontWeight: dashboardSection === item.id ? 700 : 600, '&:hover': { bgcolor: dashboardSection === item.id ? '#F3F0EB' : 'rgba(23,40,64,.04)' } }}>{item.label}{item.id === 'MATERIALS' ? ` · ${courseMaterials.length}` : item.id === 'ASSESSMENT' && data.enrollmentType === 'ONLINE' && !data.assessmentUnlocked ? ' · Locked' : ''}</Button>)}
      </Stack>
    </Paper>
    {dashboardSection === 'LEARNING' && lessonOpen && data.modules.length > 0 && <Paper elevation={0} sx={{ mb: 2, p: 1.5, borderRadius: 3, border: '1px solid rgba(23,40,64,.09)', bgcolor: 'white' }}>
      <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: .75, scrollbarWidth: 'thin' }}>{data.modules.map((courseModule, index) => <Button key={courseModule.id} size="small" variant={moduleIndex === index ? 'contained' : 'outlined'} onClick={() => { setModuleIndex(index); setPageIndex(0); setLessonOpen(true) }} sx={{ flex: '0 0 auto', borderRadius: 99 }}>{courseModule.day_number ? `Day ${courseModule.day_number} · ` : ''}{courseModule.title || `Module ${index + 1}`}</Button>)}</Stack>
      {module ? <Stack direction="row" spacing={.75} sx={{ overflowX: 'auto', pt: 1, scrollbarWidth: 'thin' }}>{module.module_pages.map((coursePage, index) => <Button key={coursePage.id} size="small" color="inherit" variant="text" onClick={() => { setPageIndex(index); setLessonOpen(true) }} sx={{ flex: '0 0 auto', borderRadius: 2, color: pageIndex === index ? 'primary.main' : 'text.secondary', bgcolor: pageIndex === index ? 'rgba(23,40,64,.06)' : 'transparent', fontWeight: pageIndex === index ? 700 : 500 }}>{coursePage.title || `Lesson ${index + 1}`}</Button>)}</Stack> : <Typography variant="body2" color="text.secondary" sx={{ pt: 1 }}>Choose a module to revisit its lessons.</Typography>}
    </Paper>}
    {dashboardSection === 'MATERIALS' ? <Card elevation={0} sx={{ border: '1px solid rgba(23,40,64,.09)', borderRadius: 4 }}><CardContent sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="overline" color="secondary.dark" sx={{ letterSpacing: 1.5 }}>YOUR COURSE LIBRARY</Typography><Typography component="h2" variant="h5" fontWeight={700}>Class materials</Typography><Typography color="text.secondary" sx={{ mt: .5, mb: 2 }}>Browse the slides and presentations shared for each lesson.</Typography>
      {courseMaterials.length ? <><Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5, flexWrap: 'wrap' }}><Chip size="small" icon={<SlideshowRounded />} label={`${slideIndex + 1} of ${courseMaterials.length} presentations`} /><Typography variant="body2" color="text.secondary">{activeSlide?.dayNumber ? `Day ${activeSlide.dayNumber} · ` : ''}{activeSlide?.moduleTitle} · {activeSlide?.pageTitle}</Typography>{courseMaterials.length > 1 && <TextField select size="small" label="Choose presentation" value={slideIndex} onChange={event => setSlideIndex(Number(event.target.value))} sx={{ minWidth: { xs: '100%', sm: 260 }, ml: 'auto' }}>{courseMaterials.map((item: Record<string, any>, index: number) => <MenuItem key={`${item.path || item.url}-${index}`} value={index}>{item.name || `Presentation ${index + 1}`} · {item.moduleTitle}</MenuItem>)}</TextField>}</Stack><Paper variant="outlined" sx={{ overflow: 'hidden', borderRadius: 3, bgcolor: '#F8F8FA' }}><Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ px: { xs: 1.5, md: 2 }, py: 1.25, bgcolor: 'rgba(255,255,255,.85)', borderBottom: '1px solid rgba(23,40,64,.08)' }}><Typography fontWeight={700} noWrap>{activeSlide?.name || `Presentation ${slideIndex + 1}`}</Typography><Stack direction="row" spacing={.5}><IconButton aria-label="Expand presentation" onClick={() => setSlidesExpanded(true)}><OpenInFullRounded fontSize="small" /></IconButton><Button size="small" href={activeSlide?.url} target="_blank" rel="noreferrer">Open</Button></Stack></Stack><Box component="iframe" key={activeSlide?.path || activeSlide?.url || slideIndex} src={activeSlideSource} title={activeSlide?.name || `Presentation ${slideIndex + 1}`} sx={{ display: 'block', width: '100%', height: { xs: 360, md: 600 }, border: 0, bgcolor: 'white' }} /></Paper><Stack direction="row" justifyContent="space-between" sx={{ mt: 1.25 }}><Button disabled={slideIndex === 0} onClick={() => setSlideIndex(index => Math.max(0, index - 1))}>Previous</Button><Button disabled={slideIndex >= courseMaterials.length - 1} onClick={() => setSlideIndex(index => Math.min(courseMaterials.length - 1, index + 1))}>Next presentation</Button></Stack></> : <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 3, bgcolor: '#FAFAFB' }}><SlideshowRounded sx={{ fontSize: 40, color: 'text.secondary' }} /><Typography fontWeight={700} sx={{ mt: 1 }}>No class materials yet</Typography><Typography color="text.secondary">Your instructor’s slides and presentations will appear here.</Typography></Paper>}
    </CardContent></Card> : dashboardSection === 'LEARNING' && !lessonOpen ? <Card elevation={0} sx={{ border: '1px solid rgba(23,40,64,.09)', borderRadius: 4 }}><CardContent sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="overline" color="secondary.dark" sx={{ letterSpacing: 1.5 }}>COURSE SYLLABUS</Typography><Typography component="h2" variant="h5" fontWeight={700}>Learning path</Typography><Typography color="text.secondary" sx={{ mt: .5 }}>{data.modules.reduce((count, item) => count + item.module_pages.length, 0)} topics · choose a topic to open its lesson</Typography>
      {data.modules.length ? <Stack spacing={1.25} sx={{ mt: 2 }}>{data.modules.map((courseModule, moduleNumber) => <Paper key={courseModule.id} variant="outlined" sx={{ p: { xs: 1.5, md: 2 }, borderRadius: 3 }}><Stack direction="row" spacing={1} alignItems="center"><Chip size="small" label={courseModule.day_number ? `Day ${courseModule.day_number}` : `Module ${moduleNumber + 1}`} /><Typography fontWeight={700} sx={{ flex: 1 }}>{courseModule.title || `Module ${moduleNumber + 1}`}</Typography><Typography variant="caption" color="text.secondary">{courseModule.module_pages.length} topics</Typography>{completed.includes(moduleNumber) && <Chip size="small" color="success" label="Complete" />}</Stack><Stack spacing={.5} sx={{ mt: 1 }}>{courseModule.module_pages.map((topic, topicNumber) => <Button key={topic.id} fullWidth onClick={() => { setModuleIndex(moduleNumber); setPageIndex(topicNumber); setLessonOpen(true) }} sx={{ justifyContent: 'flex-start', textAlign: 'left', textTransform: 'none', borderRadius: 2, py: 1, px: 1, color: 'text.primary', '&:hover': { bgcolor: 'rgba(23,40,64,.045)' } }}><Chip size="small" variant="outlined" label={topicNumber + 1} sx={{ mr: 1.25, minWidth: 34 }} /><Typography sx={{ flex: 1, fontWeight: 550 }}>{topic.title || `Topic ${topicNumber + 1}`}</Typography><Typography variant="caption" color="primary.main">Open</Typography></Button>)}</Stack></Paper>)}</Stack> : <Alert severity="info" sx={{ mt: 2 }}>Your instructor has not added any topics yet.</Alert>}
    </CardContent></Card> : dashboardSection === 'LEARNING' && module ? <Card elevation={0} sx={{ border: '1px solid #E8DDCB', borderRadius: 4 }}><CardContent sx={{ p: { xs: 2.5, md: 5 } }}>
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}><Chip size="small" label={`Module ${moduleIndex + 1} · ${pageIndex + 1}/${module.module_pages.length}`} /><Chip size="small" label={completed.includes(moduleIndex) ? 'Complete' : 'In progress'} color={completed.includes(moduleIndex) ? 'success' : 'default'} /></Stack>
      <Typography variant="overline">{module.title}</Typography><Typography component="h2" sx={{ fontSize: { xs: 27, md: 36 }, fontWeight: 600, mb: 2 }}>{page?.title || module.title}</Typography>
      {pageIndex === 0 && !!module.description && <Paper variant="outlined" sx={{ p: 2, mb: 2.5, borderRadius: 2.5, bgcolor: '#F3F7F1', borderColor: '#D8E5D3' }}><Typography variant="overline" color="success.dark" fontWeight={700}>Module overview and learning goals</Typography><Typography sx={{ mt: 0.5, lineHeight: 1.75 }}>{module.description}</Typography></Paper>}
      {content.mdx ? <MdxContent source={String(content.mdx)} /> : !!content.body && <Stack spacing={1.5} sx={{ mb: 3 }}>{formatBodyParagraphs(content.body).map((paragraph, index) => { const example = /^(example|try this|instructions?|important|remember|safety):/i.test(paragraph); return <Paper key={index} variant="outlined" sx={{ p: { xs: 1.5, md: 2.25 }, borderRadius: 2.5, borderColor: example ? '#D7B477' : '#E8DDCB', bgcolor: example ? '#FFF9EC' : '#FFFEFC' }}>{example && <Typography variant="overline" color="secondary.dark" fontWeight={700}>{paragraph.slice(0, paragraph.indexOf(':'))}</Typography>}<Typography sx={{ fontSize: { xs: 16, md: 17 }, lineHeight: 1.85 }}>{example ? paragraph.slice(paragraph.indexOf(':') + 1).trim() : paragraph}</Typography></Paper> })}</Stack>}
      {Array.isArray(content.learningObjectives) && <Paper variant="outlined" sx={{ p: 2, mb: 2, borderColor: '#D8E5D3', bgcolor: '#F3F7F1' }}><Typography fontWeight={700} sx={{ mb: 1 }}>By the end of this module, you can</Typography><Stack spacing={0.75}>{content.learningObjectives.map((objective: string, index: number) => <Typography key={index} sx={{ pl: 1 }}>• {objective}</Typography>)}</Stack></Paper>}
      {Array.isArray(content.examples) && <Stack spacing={1} sx={{ mb: 2 }}>{content.examples.map((example: Record<string, string>, index: number) => <Paper key={index} variant="outlined" sx={{ p: 2, borderRadius: 2.5, borderColor: '#E6D4B6', bgcolor: '#FFF9EF' }}><Typography variant="overline" color="secondary.dark" fontWeight={700}>{example.title || `Example ${index + 1}`}</Typography><Typography sx={{ lineHeight: 1.75, mt: 0.5 }}>{example.text || example.body}</Typography></Paper>)}</Stack>}
      {Array.isArray(content.steps) && <Paper variant="outlined" sx={{ p: 2, mb: 2, borderColor: '#D3E1EC', bgcolor: '#F5F9FC' }}><Typography fontWeight={700} sx={{ mb: 1.25 }}>Your steps</Typography><Stack spacing={1}>{content.steps.map((step: string, index: number) => <Stack key={index} direction="row" spacing={1.25} alignItems="flex-start"><Chip size="small" label={index + 1} color="primary" variant="outlined" /><Typography sx={{ lineHeight: 1.7 }}>{step}</Typography></Stack>)}</Stack></Paper>}
      {!!content.question && !imageComparison && <Paper sx={{ p: 2, mb: 2, bgcolor: '#F2F7F1', borderLeft: '4px solid #347A4A' }}><Typography component="h3" fontWeight={700} sx={{ fontSize: 18 }}>{String(content.question)}</Typography></Paper>}
      {Array.isArray(content.paragraphs) && (content.paragraphs as any[]).map(p => <Paper key={p.label} sx={{ p: 2, mb: 1 }}><Typography fontWeight={700}>Paragraph {p.label}</Typography><Typography>{p.text}</Typography></Paper>)}
      {Array.isArray(content.tools) && <Stack direction={{ xs:'column', sm:'row' }} flexWrap="wrap" gap={1} sx={{ mb: 2 }}>{(content.tools as any[]).map(tool=><Paper key={tool.name} sx={{ p:2, flex:'1 1 220px' }}><Typography fontWeight={700}>{tool.name}</Typography><Typography variant="body2" sx={{ my:1 }}>{tool.does}</Typography><Typography variant="body2"><strong>Try:</strong> {tool.try}</Typography></Paper>)}</Stack>}
      {page?.page_type === 'MCQ' && <Stack spacing={1}>{activityOptionOrder.map((optionIndex, displayIndex) => { const picked = selected === optionIndex; const color = state[`${responseKey}:answered`] && optionIndex === revealedCorrectAnswer ? 'success.main' : picked && !answerCorrect ? 'error.main' : 'divider'; return <Button key={optionIndex} disabled={busy} variant="outlined" onClick={() => selectActivity(optionIndex)} sx={{ justifyContent: 'flex-start', textAlign: 'left', borderColor: color, color: 'text.primary', whiteSpace: 'normal' }}>{String.fromCharCode(65 + displayIndex)}. {options[optionIndex]}</Button> })}{state[`${responseKey}:answered`] && <Alert severity={answerCorrect ? 'success' : 'warning'}>{String(state[`${responseKey}:explanation`] || content.explanation || (answerCorrect ? 'That is correct.' : `Review the page and try again. Correct answer: ${options[revealedCorrectAnswer] || ''}`))}</Alert>}</Stack>}
      {page?.page_type === 'FILL_BLANKS' && <Stack spacing={1.5}><Typography color="text.secondary">Complete each blank, then check your answers.</Typography>{Array.from({ length: blankCount }, (_, index) => <TextField key={index} label={`Blank ${index + 1}`} value={(state[`${responseKey}:blankAnswers`] || [])[index] || ''} onChange={event => { const answers = [...(state[`${responseKey}:blankAnswers`] || [])]; answers[index] = event.target.value; setState(current => ({ ...current, [`${responseKey}:blankAnswers`]: answers, [`${responseKey}:answered`]: false })) }} />)}<Button variant="contained" disabled={busy || !(state[`${responseKey}:blankAnswers`] || []).length || (state[`${responseKey}:blankAnswers`] || []).some((answer: string) => !answer.trim())} onClick={() => void submitFillBlanks()} sx={{ alignSelf: 'flex-start' }}>Check answers</Button>{state[`${responseKey}:answered`] && <Alert severity={state[`${responseKey}:correct`] ? 'success' : 'warning'}>{state[`${responseKey}:explanation`] || (state[`${responseKey}:correct`] ? 'That is correct.' : 'Review the lesson and try again.')}</Alert>}</Stack>}
      {imageComparison && <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ my: 3 }}>{(content.images as any[] || []).map((im, i) => <Paper key={i} variant="outlined" sx={{ flex: 1, p: 2, borderRadius: 3, bgcolor: '#FAF8F4' }}><Box component="img" src={resolveActivityImage(im.src)} alt={`Comparison image ${i + 1}`} onError={(e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.display = 'none' }} sx={{ width: '100%', height: { xs: 240, md: 340 }, objectFit: 'contain' }} /></Paper>)}</Stack>}
      {page?.page_type === 'IMAGE_SELECTION' && !imageComparison && (
        <>
          <Stack direction="row" spacing={2}>
            {(content.images as any[] || []).map((im, i) => (
              <Paper key={i} onClick={() => selectActivity(i)} sx={{ flex: 1, p: 2, cursor: 'pointer', border: selected === i ? '2px solid #347A4A' : '1px solid #ddd' }}>
                <Box component="img" src={resolveActivityImage(im.src)} alt={im.label} onError={(e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.display = 'none' }} sx={{ width: '100%', height: 220, objectFit: 'contain' }} />
                <Typography align="center">{im.label}</Typography>
              </Paper>
            ))}
          </Stack>
          {state[`${responseKey}:answered`] && (
            <Alert severity={answerCorrect ? 'success' : 'warning'} sx={{ mt: 2 }}>
              {state[`${responseKey}:explanation`] || content.explanation || (answerCorrect ? 'That is correct.' : 'Review the images and try again.')}
            </Alert>
          )}
        </>
      )}
      {page?.page_type === 'MATCHING' && <Stack direction={{xs:'column',md:'row'}} spacing={2}>{<Stack flex={1} spacing={1}><Typography fontWeight={700}>Concepts</Typography>{(content.pairs as any[] || []).map((pair,i)=><Button key={i} variant={matchLeft===String(i)?'contained':'outlined'} color={matched[i]!==undefined?'success':'primary'} disabled={matched[i]!==undefined} onClick={()=>setMatchLeft(String(i))}>{pair.left}</Button>)}</Stack>}<Stack flex={1} spacing={1}><Typography fontWeight={700}>Definitions · choose one</Typography>{defs.map((definition,i)=><Button key={i} variant="outlined" disabled={!matchLeft||Object.values(matched).includes(definition.value)} onClick={()=>{const left=Number(matchLeft);if(definition.original===left){const next={...matched,[left]:definition.value};setState({...state,[`${responseKey}:matches`]:next,[`${responseKey}:answered`]:Object.keys(next).length===(content.pairs as any[]).length});setMatchFeedback('Correct match!')}else setMatchFeedback('Not a match yet. Try another definition.');setMatchLeft('');window.setTimeout(()=>setMatchFeedback(''),1200)}}>{definition.value}</Button>)}</Stack>{matchFeedback&&<Alert severity={matchFeedback.startsWith('Correct')?'success':'warning'}>{matchFeedback}</Alert>}</Stack>}
      {page?.page_type === 'NOTES' && <Alert severity="info" sx={{ mt: 2 }}>What did you understand from this module? Write the important things in your notebook.</Alert>}
      {page?.page_type === 'DISCUSSION' && <TextField fullWidth multiline minRows={4} label={String(content.responseLabel || 'Your thoughts')} value={responses[responseKey] || ''} onChange={e => setResponses({ ...responses, [responseKey]: e.target.value })} helperText="Your response is saved with your course progress." />}
      {content.reflectionQuestion && <Typography fontWeight={700} sx={{ mt: 2 }}>{String(content.reflectionQuestion)}</Typography>}
      {page?.page_type === 'PRACTICAL_ACTIVITY' && <TextField fullWidth multiline minRows={4} label={String(content.responseLabel || 'What did you try?')} value={responses[responseKey] || ''} onChange={e => setResponses({ ...responses, [responseKey]: e.target.value })} helperText="Your response is saved with your course progress." />}
      {page?.page_type === 'GROUP_PLANNING' && <Stack spacing={1} sx={{ mt: 2 }}><TextField label="Group name" value={groupForm.groupName} onChange={e=>setGroupForm({...groupForm,groupName:e.target.value})}/><TextField label="Team members" value={groupForm.teamMembers} onChange={e=>setGroupForm({...groupForm,teamMembers:e.target.value})}/><TextField select label="Project type" value={groupForm.projectType} onChange={e=>setGroupForm({...groupForm,projectType:e.target.value})}>{['Article','Short story','Image','Study guide','MCQ questions'].map(x=><MenuItem key={x} value={x}>{x}</MenuItem>)}</TextField><TextField label="AI tool" value={groupForm.aiTool} onChange={e=>setGroupForm({...groupForm,aiTool:e.target.value})}/><TextField label="Project idea" value={groupForm.projectIdea} onChange={e=>setGroupForm({...groupForm,projectIdea:e.target.value})}/><TextField multiline minRows={4} label="Group plan and contributions" value={groupForm.description} onChange={e=>setGroupForm({...groupForm,description:e.target.value})}/>{state.groupId&&<Alert severity="info">Group ID: {state.groupId}. Your team can continue using this group.</Alert>}<Button disabled={busy||!groupForm.groupName||!groupForm.projectIdea} variant="outlined" onClick={()=>void saveGroupActivity('plan')}>Save Group Plan</Button>{groupStatus&&<Alert severity={groupStatus.includes('saved')?'success':'info'}>{groupStatus}</Alert>}</Stack>}
      {page?.page_type === 'GROUP_SUBMISSION' && <Stack spacing={1} sx={{ mt: 2 }}><TextField label="Project title" value={groupForm.projectTitle} onChange={e=>setGroupForm({...groupForm,projectTitle:e.target.value})}/><TextField label="AI tool used" value={groupForm.aiTool} onChange={e=>setGroupForm({...groupForm,aiTool:e.target.value})}/><TextField multiline minRows={3} label="Short project description" value={groupForm.description} onChange={e=>setGroupForm({...groupForm,description:e.target.value})}/><TextField multiline minRows={8} label="Final AI-generated output" value={groupForm.generatedContent} onChange={e=>setGroupForm({...groupForm,generatedContent:e.target.value})}/><Button component="label" variant="outlined">Upload image or document<input hidden type="file" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" onChange={e=>{const f=e.target.files?.[0];if(f)void uploadGroupFile(f)}}/></Button>{groupForm.filePath&&<Typography variant="body2">Attached file: {groupForm.filePath.split('/').pop()}</Typography>}<Button disabled={busy||!state.groupId||!groupForm.projectTitle||(!groupForm.generatedContent.trim()&&!groupForm.filePath)} variant="contained" onClick={()=>void saveGroupActivity('submit')}>Submit Group Project</Button>{groupStatus&&<Alert severity={groupStatus.includes('successfully')?'success':'info'}>{groupStatus}</Alert>}</Stack>}
      {page?.page_type !== 'NOTES' && pageIndex === module.module_pages.length - 1 && <Alert severity="info" sx={{ mt: 2 }}>What did you understand from this module? Write the important things in your notebook.</Alert>}
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 4 }}><Button disabled={moduleIndex === 0 && pageIndex === 0} onClick={() => { if (pageIndex > 0) setPageIndex(pageIndex - 1); else if (moduleIndex > 0) { setModuleIndex(moduleIndex - 1); setPageIndex(Math.max(0, data.modules[moduleIndex - 1].module_pages.length - 1)) } }}>Previous</Button><Button variant="contained" disabled={!requiredComplete} onClick={() => void nextPage()}>{moduleIndex === data.modules.length - 1 && pageIndex === module.module_pages.length - 1 ? 'Complete module & continue' : 'Next'}</Button></Stack>
    </CardContent></Card> : dashboardSection === 'ASSESSMENT' && data.enrollmentType === 'ONLINE' ? <Card elevation={0} sx={{ border: '1px solid rgba(23,40,64,.09)', borderRadius: 4 }}><CardContent><Typography variant='h5' fontWeight={700}>Final course assessment</Typography>{data.assessmentUnlocked ? <><Typography color='text.secondary' sx={{ my: 1 }}>Your instructor has unlocked the assessment.</Typography><Button variant='contained' href={`/assessment?courseId=${encodeURIComponent(data.course.id)}`}>Open assessment</Button></> : <Alert severity='info' sx={{ mt: 1 }}>Your instructor will unlock this assessment when the class is ready.</Alert>}</CardContent></Card> : dashboardSection === 'LEARNING' && data.course.duration_days > 1 && data.currentDay < data.course.duration_days ? <Card><CardContent><Typography variant="h4">Day {data.currentDay} complete</Typography><Alert severity="success" sx={{mt:2}}>Your progress is saved. The next day will appear when your teacher activates it.</Alert></CardContent></Card> : dashboardSection === 'LEARNING' && !module ? <Card elevation={0} sx={{ border: '1px solid rgba(23,40,64,.09)', borderRadius: 4 }}><CardContent sx={{ p: { xs: 2.5, md: 4 } }}><Chip color='success' label='Learning path complete' /><Typography variant='h5' fontWeight={700} sx={{ mt: 1.5 }}>You reached the end of the available lessons.</Typography><Typography color='text.secondary' sx={{ mt: .75, mb: 2 }}>Revisit any lesson, browse class materials, or open your assessment from the course sections above.</Typography><Button variant='contained' onClick={() => setDashboardSection('ASSESSMENT')} sx={{ borderRadius: 99 }}>Go to assessment</Button></CardContent></Card> : result ? <Card><CardContent><Typography variant="h4">Assessment result</Typography><Alert severity={result.passed ? 'success' : 'warning'} sx={{ my: 2 }}>You scored {result.correctAnswers}/{result.totalQuestions} ({result.scorePercentage}%). {result.passed ? 'You passed!' : `You need ${passing}% to pass. You can retake the assessment.`}</Alert>{result.review?.map((q: any, i: number) => <Paper key={q.id} sx={{ p: 2, my: 1 }}><Typography fontWeight={700}>{i + 1}. {q.question}</Typography>{shuffledIndexes(`${shuffleSeed}:${q.id || i}`, q.options.length).map((j, displayIndex) => <Typography key={j} color={j === q.correctAnswer ? 'success.main' : j === q.selectedAnswer ? 'error.main' : 'text.secondary'}>{j === q.selectedAnswer ? 'Your answer: ' : ''}{String.fromCharCode(65 + displayIndex)}. {q.options[j]}</Typography>)}<Typography variant="body2" sx={{ mt: 1 }}>{q.explanation}</Typography></Paper>)}{result.passed&&!previewMode&&<Stack spacing={1} sx={{mt:2}}>{certificateUrl?<Button variant="contained" href={certificateUrl} target="_blank" rel="noreferrer">Download Certificate</Button>:<><Alert severity={certificateStatus.includes('unavailable')||certificateStatus.includes('temporarily')?'warning':'info'}>{certificateStatus || 'Preparing your certificate…'}</Alert>{certificateStatus&&<Button variant="outlined" onClick={()=>void requestCertificate()}>Try certificate again</Button>}</>}</Stack>}{!result.passed && <Button variant="outlined" sx={{ mt: 2 }} onClick={() => { setResult(null); setQuizAnswers({}); setQuizIndex(0); setShuffleSeed(Math.random().toString(36).slice(2)) }}>Retake assessment</Button>}</CardContent></Card> : <Card><CardContent><Typography variant="h4">Final course assessment</Typography><Typography color="text.secondary" sx={{ my: 1 }}>{data.course.assessment_config?.instructions || 'Answer every question, then review your choices before submitting.'} Passing score: {passing}%.</Typography>{assessmentQuestion ? <><Typography>Question {quizIndex + 1} of {data.assessment.length}</Typography><Typography fontWeight={700} sx={{ my: 2 }}>{assessmentQuestion.question_text}</Typography><RadioGroup value={quizAnswers[assessmentQuestion.id] ?? ''} onChange={e => setQuizAnswers({ ...quizAnswers, [assessmentQuestion.id]: Number(e.target.value) })}>{shuffledQuizOptions.map((optionIndex, displayIndex) => <FormControlLabel key={optionIndex} value={optionIndex} control={<Radio />} label={`${String.fromCharCode(65 + displayIndex)}. ${assessmentQuestion.options[optionIndex]}`} />)}</RadioGroup><Stack direction="row" justifyContent="space-between" sx={{ mt: 2 }}><Button disabled={!quizIndex} onClick={() => setQuizIndex(quizIndex - 1)}>Previous question</Button>{quizIndex < data.assessment.length - 1 ? <Button disabled={quizAnswers[assessmentQuestion.id] === undefined} onClick={() => setQuizIndex(quizIndex + 1)}>Next question</Button> : <Button disabled={Object.keys(quizAnswers).length !== data.assessment.length || busy} onClick={() => void submitAssessment()} variant="contained">Submit assessment</Button>}</Stack><Button sx={{ mt: 1 }} onClick={() => setState({ ...state, reviewQuiz: true })}>Review answers</Button>{state.reviewQuiz && <Alert severity="info" sx={{ mt: 2 }}>{data.assessment.map((q, i) => `${i + 1}: ${quizAnswers[q.id] === undefined ? 'Unanswered' : `Option ${String.fromCharCode(65 + shuffledIndexes(`${shuffleSeed}:${q.id}`, q.options.length).indexOf(quizAnswers[q.id]))}`}`).join(' · ')}</Alert>}</> : <Alert severity="warning">No published assessment questions are available yet.</Alert>}</CardContent></Card>}
    <Dialog open={slidesExpanded && Boolean(activeSlide)} onClose={() => setSlidesExpanded(false)} fullWidth maxWidth="xl"><DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>{activeSlide?.name || 'Class presentation'}<IconButton aria-label="Close presentation" onClick={() => setSlidesExpanded(false)}><CloseRounded /></IconButton></DialogTitle><DialogContent sx={{ p: 0 }}><Box component="iframe" src={activeSlideSource} title={activeSlide?.name || 'Class presentation'} sx={{ display: 'block', width: '100%', height: '80vh', border: 0 }} /></DialogContent></Dialog>
    {error && data && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
  </Container></Box>
}

Course.getLayout = page => <MainLayout>{page}</MainLayout>
export default Course

export const getServerSideProps: GetServerSideProps = async () => ({ props: {} })
