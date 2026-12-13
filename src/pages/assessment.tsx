import React, { useEffect, useState } from 'react'
import Head from 'next/head'
import { Alert, Box, Button, Card, CardContent, CircularProgress, Container, FormControlLabel, LinearProgress, Radio, RadioGroup, Stack, Typography } from '@mui/material'
import { useRouter } from 'next/router'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

type Question = { id: string; question_text: string; options: string[] }
type Result = { id: string; enrollmentId: string; totalQuestions: number; correctAnswers: number; scorePercentage: number; passed: boolean }

const Assessment: NextPageWithLayout = () => {
  const router = useRouter()
  const courseId = typeof router.query.courseId === 'string' ? router.query.courseId : ''
  const [title] = useState('Final assessment')
  const [questions, setQuestions] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [certificateUrl, setCertificateUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!router.isReady || !courseId) return
    fetch('/api/assessments/' + encodeURIComponent(courseId)).then(async response => {
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Assessment could not be loaded.')
      setQuestions(data.questions || [])
    }).catch(err => setError(err instanceof Error ? err.message : 'Assessment could not be loaded.')).finally(() => setLoading(false))
  }, [router.isReady, courseId])
  useEffect(() => {
    if (!result?.passed) return
    fetch('/api/certificates/' + encodeURIComponent(result.enrollmentId), { method: 'POST' }).then(async response => {
      const data = await response.json()
      if (response.ok) setCertificateUrl(data.url)
    }).catch(() => undefined)
  }, [result])
  const submit = async (): Promise<void> => {
    if (busy || !courseId) return
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/assessments/' + encodeURIComponent(courseId), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: questions.map(question => ({ questionId: question.id, selectedAnswer: answers[question.id] })) }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Assessment could not be submitted.')
      setResult(data.result)
    } catch (err) { setError(err instanceof Error ? err.message : 'Assessment could not be submitted.') }
    finally { setBusy(false) }
  }
  return <>
    <Head><title>{title} | Hands On AI</title><meta name="robots" content="noindex" /></Head>
    <Box sx={{ py: { xs: 4, md: 7 }, minHeight: '70vh', bgcolor: '#F5F5F7', backgroundImage: 'radial-gradient(ellipse at 90% 0%, rgba(220,187,139,.18), transparent 36%)' }}><Container maxWidth="md">
      <Button onClick={() => router.back()} sx={{ mb: 2, borderRadius: 99 }}>← Back to profile</Button>
      <Box sx={{ mb: 3 }}><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 1.8 }}>ONLINE COURSE · FINAL CHECKPOINT</Typography>
      <Typography component="h1" sx={{ fontSize: { xs: 34, md: 48 }, fontWeight: 700, letterSpacing: '-.045em', mb: 1 }}>{title}</Typography>
      {!loading && !result && questions.length > 0 && <Stack spacing={1} sx={{ mt: 2 }}><Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Your progress</Typography><Typography variant="body2" fontWeight={700}>{Object.keys(answers).length} of {questions.length} answered</Typography></Stack><LinearProgress variant="determinate" value={Object.keys(answers).length / questions.length * 100} sx={{ height: 7, borderRadius: 99, bgcolor: 'rgba(23,40,64,.08)', '& .MuiLinearProgress-bar': { borderRadius: 99 } }} /></Stack>}</Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box> : result ? <Card elevation={0} sx={{ borderRadius: 4, border: '1px solid #E8DDCB' }}><CardContent sx={{ p: { xs: 2.5, md: 4 } }}><Typography variant="h5" fontWeight={700}>{result.passed ? 'You passed!' : 'Assessment complete'}</Typography><Alert severity={result.passed ? 'success' : 'warning'} sx={{ my: 2 }}>Score: {result.correctAnswers} of {result.totalQuestions} ({result.scorePercentage}%). {result.passed ? 'Your course is marked complete.' : 'Contact your instructor if you need another attempt.'}</Alert>{result.passed && certificateUrl && <Button variant="contained" href={certificateUrl} target="_blank" rel="noreferrer">Download your certificate</Button>}</CardContent></Card>
        : questions.length ? <Stack spacing={1.5}>{questions.map((question, index) => <Card key={question.id} elevation={0} sx={{ borderRadius: 4, border: '1px solid rgba(23,40,64,.09)', bgcolor: 'rgba(255,255,255,.9)', boxShadow: '0 8px 24px rgba(23,40,64,.035)' }}><CardContent sx={{ p: { xs: 2.25, md: 3 } }}><Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.2 }}>QUESTION {index + 1} OF {questions.length}</Typography><Typography fontWeight={700} sx={{ mt: .5, mb: 1.5, fontSize: { xs: 17, md: 19 }, lineHeight: 1.5 }}>{question.question_text}</Typography><RadioGroup value={answers[question.id] ?? ''} onChange={event => setAnswers(current => ({ ...current, [question.id]: Number(event.target.value) }))} sx={{ gap: .75 }}>{question.options.map((option, optionIndex) => <FormControlLabel key={optionIndex} value={optionIndex} control={<Radio />} label={option} sx={{ m: 0, px: 1, py: .5, border: '1px solid', borderColor: answers[question.id] === optionIndex ? 'primary.main' : 'rgba(23,40,64,.09)', borderRadius: 2.5, bgcolor: answers[question.id] === optionIndex ? 'rgba(23,40,64,.045)' : 'white', transition: 'background-color 160ms ease, border-color 160ms ease', '& .MuiFormControlLabel-label': { lineHeight: 1.5 }, '@media (prefers-reduced-motion: reduce)': { transition: 'none' } }} />)}</RadioGroup></CardContent></Card>)}<Card elevation={0} sx={{ position: { md: 'sticky' }, bottom: 12, p: 1.25, borderRadius: 3, border: '1px solid rgba(23,40,64,.09)', bgcolor: 'rgba(255,255,255,.92)', backdropFilter: 'blur(16px)' }}><Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" spacing={1}><Typography variant="body2" color="text.secondary" sx={{ px: 1 }}>{Object.keys(answers).length === questions.length ? 'All questions answered. Ready when you are.' : `Answer ${questions.length - Object.keys(answers).length} more question${questions.length - Object.keys(answers).length === 1 ? '' : 's'} to submit.`}</Typography><Button onClick={() => void submit()} variant="contained" size="large" disabled={busy || Object.keys(answers).length !== questions.length} sx={{ borderRadius: 99, px: 3 }}>{busy ? 'Submitting…' : 'Submit final assessment'}</Button></Stack></Card></Stack>
          : <Card elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid #E8DDCB' }}><Typography color="text.secondary">No final assessment has been published for this course yet.</Typography></Card>}
    </Container></Box>
  </>
}
Assessment.getLayout = page => <MainLayout>{page}</MainLayout>
export default Assessment
