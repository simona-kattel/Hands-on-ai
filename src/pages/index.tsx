import React, { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Button, Card, CardContent, Chip,
  Container, Dialog, Grid, IconButton, Stack, Typography,
} from '@mui/material'
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

const skills = [
  ['AI Foundations & Communication', 'Understand AI, how it learns, and how to communicate with it effectively.'],
  ['Research & AI in Daily Life', 'Explore AI in everyday life, education, creativity, and problem-solving.'],
  ['AI Video & Image Generation', 'Experiment with images, videos, stories, and other creative content.'],
  ['Vibe Coding & Prototyping', 'Turn ideas into simple games, websites, applications, and prototypes.'],
  ['Practical Projects', 'Work individually and in teams to solve problems and build with AI.'],
]
const plans = [
  { days: '1 DAY', title: 'AI Workshop', desc: 'A lively first look at AI through guided exploration and fun activities.', items: ['AI awareness and foundations', 'Basic prompting', 'Explore useful AI tools', 'Practical creative activities'] },
  { days: '3 DAYS', title: 'Hands On AI Program', desc: 'A balanced foundation that takes students from understanding AI to creating with it.', items: ['AI foundations and prompting', 'Research and AI-powered creativity', 'Image, content and video creation', 'Vibe coding introduction and project'], featured: true },
]
const curriculum = [
  ['AI Foundations & Communication', 'Understand what AI is, how it learns, and how to communicate with it effectively.'],
  ['Research & AI in Daily Life', 'Explore AI in everyday life, research, education, creativity, and problem-solving.'],
  ['AI Video & Image Generation', 'Experiment with AI images, videos, stories, and creative content.'],
  ['Vibe Coding & Prototyping', 'Turn ideas into simple games, websites, applications, and prototypes.'],
  ['Practical Projects', 'Work individually and in teams to solve problems and build with AI.'],
]
const gallery = [
  ['Critical Thinking', '/images/courses/critical-think.jpg'],
  ['Team Learning', '/images/courses/annie-spratt-QckxruozjRg-unsplash.jpg'],
  ['Ideas to Projects', '/images/courses/true-agency-o4UhdLv5jbQ-unsplash.jpg'],
  ['Building Confidence', '/images/courses/grovemade-RvPDe41lYBA-unsplash.jpg'],
  ['Planning', '/images/courses/plan.jpg'],
  ['Creativity', '/images/courses/creativity.jpg'],
]
const learningPartners = [
  { name: 'Amazon', src: '/images/companies/amazon.svg', width: 112 },
  { name: 'Google', src: '/images/companies/google.png', width: 120 },
  { name: 'Coursera', src: '/images/companies/coursera-6mz1o14okyb7bhk1kipo.webp', width: 120 },
  { name: 'Microsoft', src: '/images/companies/microsoft.png', width: 145 },
  { name: 'Claude', src: '', width: 112 },
]
type Feedback = { id: number; name: string | null; email: string | null; message: string }
const faqs = [
  ['What is Hands On AI?', 'Hands On AI is an AI education initiative where students learn practical, responsible ways to explore and create with artificial intelligence.'],
  ['Who can join the workshops?', 'Our workshops are designed for students. Contact us to discuss a program that fits your school or group.'],
  ['Do students need coding experience?', 'No. Programs begin with accessible AI foundations. Coding is introduced as an optional creative tool.'],
  ['What will students learn?', 'Students explore AI literacy, prompting, research, creativity, digital media, productivity, and building with AI.'],
  ['How are workshops conducted?', 'Sessions combine short explanations, guided tool exploration, practical activities, and collaborative projects.'],
  ['What is the difference between the programs?', 'The one-day workshop is an introduction, the three-day program builds core skills, and the three-day program builds core skills through a guided project.'],
  ['Do students build projects?', 'Yes. Practical projects are part of the learning journey, as students explore, create, and share what they have learned.'],
  ['Can you run workshops at our school?', 'Yes. Get in touch to discuss your school, group size, goals, and a suitable program.'],
  ['How can our institution get in touch?', 'Send us a message or contact us on WhatsApp to start a conversation.'],
]

const Home: NextPageWithLayout = () => {
  const [videoOpen, setVideoOpen] = useState(false)
  const [feedback, setFeedback] = useState<Feedback[]>([])
  const [gallerySlideIndex, setGallerySlideIndex] = useState(1)
  const [galleryTransition, setGalleryTransition] = useState(true)
  const [galleryPaused, setGalleryPaused] = useState(false)
  const [statsVisible, setStatsVisible] = useState(false)
  const [stats, setStats] = useState([0, 0, 0])
  const statsRef = useRef<HTMLDivElement>(null)
  const activeGalleryIndex = (gallerySlideIndex - 1 + gallery.length) % gallery.length
  const gallerySlides = [gallery[gallery.length - 1], ...gallery, gallery[0]]
  useEffect(() => {
    fetch('/api/feedback/public').then((response) => response.ok ? response.json() : Promise.reject()).then((data: { feedback?: Feedback[] }) => setFeedback(data.feedback || [])).catch(() => undefined)
  }, [])
  useEffect(() => {
    const node = statsRef.current
    if (!node || statsVisible) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setStatsVisible(true)
        observer.disconnect()
      }
    }, { threshold: 0.25 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [statsVisible])
  useEffect(() => {
    if (!statsVisible) return
    const targets = [5, 2300, 5]
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1400
    let frame = 0
    const started = performance.now()
    const tick = (now: number): void => {
      const progress = duration ? Math.min((now - started) / duration, 1) : 1
      const eased = 1 - Math.pow(1 - progress, 3)
      setStats(targets.map((target) => Math.round(target * eased)))
      if (progress < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [statsVisible])
  useEffect(() => {
    if (galleryPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const interval = window.setInterval(() => {
      setGallerySlideIndex((index) => index + 1)
    }, 7000)
    return () => window.clearInterval(interval)
  }, [galleryPaused])
  useEffect(() => {
    if (galleryTransition) return
    let nextFrame = 0
    const frame = window.requestAnimationFrame(() => {
      nextFrame = window.requestAnimationFrame(() => setGalleryTransition(true))
    })
    return () => {
      window.cancelAnimationFrame(frame)
      window.cancelAnimationFrame(nextFrame)
    }
  }, [galleryTransition])
  return <>
    <Box sx={{ py: { xs: 9, md: 16 }, position: 'relative', overflow: 'hidden', background: 'radial-gradient(circle at 82% 35%, rgba(221,190,144,.22), transparent 30%), #F5F5F7' }}>
      <Container maxWidth="lg">
        <Grid container spacing={{ xs: 5, md: 7 }} alignItems="center">
          <Grid item xs={12} md={6}>
            <Typography component="h1" sx={{ fontSize: 'clamp(40px, 5.2vw, 68px)', letterSpacing: '-.045em', fontWeight: 600, lineHeight: 1.08, mb: 2 }}><Box component="span" sx={{ display: 'inline-block', animation: 'headline-arrive 800ms cubic-bezier(.2,.7,.2,1) both', '@keyframes headline-arrive': { from: { opacity: 0, transform: 'translateY(14px)' }, to: { opacity: 1, transform: 'translateY(0)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>Hands On AI</Box><Box component="span" sx={{ display: 'block', color: 'secondary.dark', fontSize: '.46em', letterSpacing: '-.025em', mt: 2 }}>Learn AI. Create with AI. Build the future.</Box></Typography>
            <Typography sx={{ color: 'text.secondary', fontSize: { xs: 17, md: 19 }, maxWidth: 560, lineHeight: 1.8 }}>Hands On AI is a Nepal-based AI learning initiative designed for students in Grades 6–9. We help young learners explore artificial intelligence through creative experiments, teamwork, and practical projects.</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 4 }}>
              <Button href="/join" variant="contained" size="large" endIcon={<ArrowForwardRounded />}>Join Us</Button>
              <Button href="/contact#book-us" variant="outlined" size="large" sx={{ borderWidth: 1.5, '&:hover': { borderWidth: 1.5 } }}>Book Us</Button>
            </Stack>
            <Box sx={{ mt: 3, p: 2, borderRadius: 3, bgcolor: 'rgba(255,255,255,.68)', border: '1px solid rgba(23,40,64,.08)' }}>
              <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600, mb: 1.5 }}>We teach AI with inspiration from</Typography>
              <Box role="region" aria-label="Companies that inspire our AI learning" sx={{ overflow: 'hidden', py: 1, mx: -0.5, maskImage: 'linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', columnGap: { xs: 2, sm: 3 }, width: 'max-content', animation: 'inspiration-wheel 28s linear infinite', '&:hover, &:focus-within': { animationPlayState: 'paused' }, '@media (prefers-reduced-motion: reduce)': { animation: 'none', width: '100%', flexWrap: 'wrap', justifyContent: 'center' }, '@keyframes inspiration-wheel': { from: { transform: 'translateX(-50%)' }, to: { transform: 'translateX(0)' } } }}>
                  {[...learningPartners, ...learningPartners].map((partner, index) => partner.name === 'Claude' ? (
                    <Typography key={`${partner.name}-${index}`} aria-label={index < learningPartners.length ? 'Claude' : undefined} sx={{ flex: '0 0 auto', width: partner.width, height: 36, display: 'grid', placeItems: 'center', color: '#292521', fontFamily: 'Georgia, serif', fontSize: 25, fontWeight: 600, letterSpacing: '-1.4px' }}>Claude</Typography>
                  ) : (
                    <Box key={`${partner.name}-${index}`} component="img" draggable={false} src={partner.src} alt={index < learningPartners.length ? partner.name : ''} aria-hidden={index >= learningPartners.length} sx={{ flex: '0 0 auto', width: partner.width, height: 36, px: { xs: 1.25, sm: 1.75 }, boxSizing: 'content-box', objectFit: 'contain', pointerEvents: 'none' }} />
                  ))}
                </Box>
              </Box>
            </Box>
            <Stack direction="row" spacing={2.5} sx={{ mt: 4, flexWrap: 'wrap', rowGap: 1 }}>
              {['Learn by doing', 'Beginner friendly', 'Build real projects'].map((x) => <Typography key={x} variant="body2" sx={{ color: 'text.secondary', fontWeight: 700 }}>✦ {x}</Typography>)}
            </Stack>
          </Grid>
          <Grid item xs={12} md={6}>
            <Box sx={{ position: 'relative', height: { xs: 320, md: 490 }, border: '1px solid rgba(23,40,64,.14)', borderRadius: 6, overflow: 'hidden', backgroundColor: '#E8DDCB', boxShadow: '0 28px 70px rgba(23,40,64,.12)' }}>
              {/* Replace this editable image with an approved Hands On AI workshop photo when available. */}
              <Image src="/images/home-hero.jpg" alt="Students exploring ideas together" layout="fill" priority sizes="(max-width: 900px) 100vw, 50vw" quality={75} style={{ objectFit: 'contain' }} />
              <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgba(23,40,64,.54), transparent 55%)' }} />
              <Box sx={{ position: 'absolute', bottom: 24, left: 26, color: 'white' }}><Typography variant="overline" sx={{ letterSpacing: 2 }}>CURIOUS MINDS, PRACTICAL AI</Typography><Typography sx={{ fontSize: 22, fontWeight: 700 }}>A future you can make</Typography></Box>
            </Box>
          </Grid>
        </Grid>
      </Container>
    </Box>

    <Box ref={statsRef} aria-label="Hands On AI at a glance" sx={{ py: { xs: 4, md: 5 }, bgcolor: '#172840', color: 'white', overflow: 'hidden' }}>
      <Container maxWidth="lg">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: { xs: 1, sm: 0 }, borderRadius: 4, background: 'radial-gradient(circle at 50% 0%, rgba(221,190,144,.16), transparent 60%)' }}>
          {[
            { value: `${stats[0]}+`, label: 'years of experience', detail: 'Making AI learning practical' },
            { value: `${stats[1].toLocaleString()}+`, label: 'website visits', detail: 'Curiosity about AI is growing' },
            { value: `${stats[2]}`, label: 'practical skill areas', detail: 'Explore, create, and build with AI' },
          ].map((item, index) => <Box key={item.label} sx={{ textAlign: 'center', px: 2, py: { xs: 2.5, sm: 1.5 }, borderRight: { sm: index < 2 ? '1px solid rgba(255,255,255,.16)' : 0 }, animation: 'stat-arrive 650ms both', animationDelay: `${index * 120}ms`, '@keyframes stat-arrive': { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'translateY(0)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
            <Typography sx={{ color: 'secondary.light', fontSize: { xs: 38, md: 48 }, lineHeight: 1.1, fontWeight: 750, letterSpacing: '-.045em', fontVariantNumeric: 'tabular-nums' }}>{item.value}</Typography>
            <Typography sx={{ mt: .8, fontWeight: 700, fontSize: { xs: 15, md: 17 } }}>{item.label}</Typography>
            <Typography variant="body2" sx={{ mt: .4, color: 'rgba(255,255,255,.62)' }}>{item.detail}</Typography>
          </Box>)}
        </Box>
      </Container>
    </Box>

    <Box sx={{ py: { xs: 8, md: 11 }, backgroundColor: 'primary.main', color: 'primary.contrastText' }}><Container maxWidth="lg"><Grid container spacing={4} alignItems="center"><Grid item xs={12} md={5}><Typography variant="overline" sx={{ color: 'secondary.main', fontWeight: 700, letterSpacing: 1.6 }}>MEET HANDS ON AI</Typography><Typography component="h2" sx={{ fontSize: { xs: 30, md: 40 }, letterSpacing: '-.035em', fontWeight: 700, mt: 1 }}>See learning come to life</Typography></Grid><Grid item xs={12} md={7}><Typography sx={{ lineHeight: 1.8, opacity: .82 }}>Get a feel for our practical, student-first approach to exploring artificial intelligence, creative tools, and new ideas.</Typography><Button onClick={() => setVideoOpen(true)} startIcon={<PlayArrowRounded />} sx={{ mt: 2, color: 'secondary.light', fontWeight: 700 }}>Watch our introduction</Button></Grid></Grid><Box sx={{ mt: 4, borderRadius: 4, overflow: 'hidden', background: 'linear-gradient(135deg,#263c58,#10223a)', minHeight: { xs: 210, md: 340 }, display: 'grid', placeItems: 'center', textAlign: 'center', p: 3 }}><Box><IconButton aria-label="Play Hands On AI introduction video" onClick={() => setVideoOpen(true)} sx={{ color: 'primary.main', bgcolor: 'secondary.main', width: 66, height: 66, '&:hover': { bgcolor: 'secondary.light', transform: 'scale(1.04)' }, transition: 'all .2s' }}><PlayArrowRounded fontSize="large" /></IconButton><Typography sx={{ mt: 2, fontWeight: 700 }}>A short introduction to Hands On AI</Typography><Typography variant="body2" sx={{ opacity: .65 }}>Our introduction video</Typography></Box></Box></Container></Box>
    <Dialog open={videoOpen} onClose={() => setVideoOpen(false)} fullWidth maxWidth="md" aria-labelledby="video-title" PaperProps={{ sx: { borderRadius: 5, overflow: 'hidden', bgcolor: 'primary.dark' } }}><Box sx={{ position: 'relative' }}><IconButton aria-label="Close video" onClick={() => setVideoOpen(false)} sx={{ position: 'absolute', right: 10, top: 10, zIndex: 2, color: 'white', bgcolor: 'rgba(13,25,43,.72)' }}><CloseRounded /></IconButton><video autoPlay controls preload="metadata" style={{ display: 'block', width: '100%', maxHeight: '80vh', background: '#0D192B' }} aria-label="Hands On AI introduction video"><source src="/images/watch_video.mp4" type="video/mp4" /></video></Box></Dialog>

    <Box id="learning-path" sx={{ py: { xs: 8, md: 12 }, background: 'linear-gradient(145deg,#F1EADF,#F7F3EC 60%,#E9EFF0)' }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>A JOURNEY FROM CURIOSITY TO CREATION</Typography><Typography component="h2" sx={{ fontSize: { xs: 34, md: 46 }, fontWeight: 600, mb: 1 }}>Learn it. Make it. Share it.</Typography><Typography sx={{ color: 'text.secondary', maxWidth: 640, mb: 4 }}>A practical learning path, paired with the skills students build at every step.</Typography><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, borderRadius: 5, overflow: 'hidden', boxShadow: '0 20px 60px rgba(23,40,64,.09)', bgcolor: 'background.paper' }}><Box sx={{ p: { xs: 2, md: 3 }, background: 'linear-gradient(160deg,#172840,#263D59)', color: 'white' }}><Stack direction="row" justifyContent="space-between" sx={{ px: 1.5, pb: 1.5 }}><Typography variant="overline" sx={{ color: 'secondary.light', fontWeight: 700, letterSpacing: 1.5 }}>THE LEARNING PLAN</Typography><Typography variant="overline" sx={{ color: 'rgba(255,255,255,.55)' }}>EXPLORE →</Typography></Stack>{curriculum.map(([title, detail], i) => <Box key={title} sx={{ display: 'grid', gridTemplateColumns: '38px 1fr', gap: 1.5, p: 1.5, borderTop: '1px solid rgba(255,255,255,.12)', borderRadius: 2, transition: 'background .2s, transform .2s', '&:hover': { bgcolor: 'rgba(255,255,255,.07)', transform: 'translateX(3px)' } }}><Typography sx={{ color: 'secondary.light', fontWeight: 700, pt: .2 }}>0{i + 1}</Typography><Box><Typography sx={{ fontWeight: 700, mb: .4 }}>{title}</Typography><Typography variant="body2" sx={{ color: 'rgba(255,255,255,.7)', lineHeight: 1.55 }}>{detail}</Typography></Box></Box>)}</Box><Box sx={{ p: { xs: 2, md: 3 }, background: 'linear-gradient(160deg,#FFFDF8,#F8F4EC)' }}><Stack direction="row" justifyContent="space-between" sx={{ px: 1.5, pb: 1.5 }}><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 1.5 }}>SKILLS YOU’LL GAIN</Typography><Typography variant="overline" sx={{ color: 'text.secondary' }}>CREATE →</Typography></Stack>{curriculum.map(([title], i) => { const skill = skills[i]; return <Box key={title} sx={{ minHeight: 82, display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', gap: 1, p: 1.5, borderTop: '1px solid #EEE7DC', borderRadius: 2, transition: 'background .2s, transform .2s', '&:hover': { bgcolor: '#F4EDE1', transform: 'translateX(3px)' } }}><Box><Typography sx={{ fontWeight: 600 }}>{skill[0]}</Typography><Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.5, mt: .3 }}>{skill[1]}</Typography></Box><Chip size="small" label={`0${i + 1}`} sx={{ bgcolor: ['#F2E6D3','#E3EBE9','#E9E3EE','#E7EDF3'][i % 4], color: 'primary.main', fontWeight: 700 }} /></Box> })}</Box></Box><Stack direction="row" spacing={1} justifyContent="center" sx={{ mt: 2, color: 'text.secondary' }}><Typography variant="body2">Each lesson leads to a skill students can put into practice.</Typography></Stack></Container></Box>

    <Box id="programs" sx={{ py: { xs: 8, md: 12 }, backgroundColor: 'primary.main', color: 'primary.contrastText' }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: 'secondary.main', fontWeight: 700, letterSpacing: 2 }}>CHOOSE YOUR LEARNING EXPERIENCE</Typography><Typography component="h2" sx={{ fontSize: { xs: 34, md: 46 }, fontWeight: 700, mb: 1 }}>Our workshop plans</Typography><Typography sx={{ opacity: .75, mb: 3 }}>Flexible programs for schools and student groups. Get in touch to find the right fit.</Typography><Grid container spacing={2.5} alignItems="stretch">{plans.map((plan) => <Grid item xs={12} md={6} key={plan.days}><Card elevation={0} sx={{ height: '100%', borderRadius: 5, bgcolor: plan.featured ? '#F2E6D3' : 'background.paper', color: 'text.primary', border: plan.featured ? '2px solid #D5AC78' : '1px solid rgba(255,255,255,.16)', transform: { md: plan.featured ? 'translateY(-8px)' : 'none' } }}><CardContent sx={{ p: { xs: 3, md: 3 } }}>{plan.featured && <Chip size="small" label="MOST BALANCED" sx={{ mb: 2, bgcolor: 'secondary.main', color: 'primary.main', fontWeight: 700 }} />}<Typography variant="overline" sx={{ display: 'block', color: 'secondary.dark', fontWeight: 800, letterSpacing: 1.5 }}>{plan.days}</Typography><Typography component="h3" sx={{ fontSize: 25, fontWeight: 700, mb: 1 }}>{plan.title}</Typography><Typography sx={{ color: 'text.secondary', minHeight: 0, lineHeight: 1.65 }}>{plan.desc}</Typography><Box component="ul" sx={{ pl: 2.5, my: 2.5, minHeight: 0, '& li': { mb: 1.2, color: 'text.secondary' } }}>{plan.items.map((item) => <li key={item}>{item}</li>)}</Box><Button href="/contact#book-us" variant={plan.featured ? 'contained' : 'outlined'} fullWidth size="large">Book a Workshop</Button></CardContent></Card></Grid>)}</Grid></Container></Box>

    <Box sx={{ py: { xs: 8, md: 11 } }}>
      <Container maxWidth="lg">
        <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>AI IN ACTION</Typography>
        <Typography component="h2" sx={{ fontSize: { xs: 34, md: 46 }, fontWeight: 750, mb: 1 }}>Learning looks like making</Typography>
        <Typography sx={{ color: 'text.secondary', maxWidth: 620, mb: 3 }}>A glimpse of the creative, collaborative work students explore.</Typography>
        <Box
          role="region"
          aria-label="AI in action gallery"
          aria-roledescription="carousel"
          onMouseEnter={() => setGalleryPaused(true)}
          onMouseLeave={() => setGalleryPaused(false)}
          sx={{ position: 'relative', width: '100%', maxWidth: 900, height: { xs: 230, md: 360 }, mx: 'auto', border: '1px solid rgba(23,40,64,.14)', borderRadius: 4, overflow: 'hidden', bgcolor: '#F8F7F4' }}
        >
          <Box
            onTransitionEnd={(event) => {
              if (event.propertyName !== 'transform') return
              if (gallerySlideIndex === gallery.length + 1) {
                setGalleryTransition(false)
                setGallerySlideIndex(1)
              } else if (gallerySlideIndex === 0) {
                setGalleryTransition(false)
                setGallerySlideIndex(gallery.length)
              }
            }}
            sx={{
              display: 'flex',
              height: '100%',
              transform: `translateX(-${gallerySlideIndex * 100}%)`,
              transition: galleryTransition ? 'transform 850ms cubic-bezier(.2, .7, .2, 1)' : 'none',
              willChange: 'transform',
            }}
          >
            {gallerySlides.map(([label, src], slideNumber) => {
              const imageIndex = (slideNumber - 1 + gallery.length) % gallery.length
              return (
                <Box key={`${label}-${slideNumber}`} role="group" aria-roledescription="slide" aria-label={`${label}, ${imageIndex + 1} of ${gallery.length}`} aria-hidden={slideNumber !== gallerySlideIndex} sx={{ position: 'relative', display: 'block', flex: '0 0 100%', width: '100%', height: '100%', minWidth: 0, overflow: 'hidden' }}>
                  <Image src={src} alt={label} layout="fill" sizes="(max-width: 900px) 100vw, 80vw" quality={75} style={{ objectFit: 'contain' }} />
                  <Box sx={{ position: 'absolute', inset: '55% 0 0', background: 'linear-gradient(transparent,rgba(13,25,43,.76))' }} />
                  <Typography sx={{ position: 'absolute', bottom: 22, left: { xs: 20, md: 32 }, color: 'white', fontSize: { xs: 18, md: 22 }, fontWeight: 700 }}>{label}</Typography>
                </Box>
              )
            })}
          </Box>
          <IconButton aria-label="Previous image" onClick={() => setGallerySlideIndex((index) => index - 1)} sx={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(13,25,43,.55)', '&:hover': { bgcolor: 'rgba(13,25,43,.8)' } }}><ChevronLeftRounded /></IconButton>
          <IconButton aria-label="Next image" onClick={() => setGallerySlideIndex((index) => index + 1)} sx={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: 'white', bgcolor: 'rgba(13,25,43,.55)', '&:hover': { bgcolor: 'rgba(13,25,43,.8)' } }}><ChevronRightRounded /></IconButton>
          <Stack direction="row" spacing={1} sx={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)' }}>
            {gallery.map(([label], index) => <IconButton key={label} aria-label={`Show ${label}`} aria-current={index === activeGalleryIndex ? 'true' : undefined} onClick={() => setGallerySlideIndex(index + 1)} sx={{ p: 0.75 }}><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: index === activeGalleryIndex ? 'white' : 'rgba(255,255,255,.55)' }} /></IconButton>)}
          </Stack>
        </Box>
      </Container>
    </Box>

    <Box id="testimonials" sx={{ py: { xs: 8, md: 10 }, bgcolor: '#F1EADF', overflow: 'hidden' }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>STUDENT & SCHOOL FEEDBACK</Typography><Typography component="h2" sx={{ fontSize: { xs: 34, md: 44 }, fontWeight: 750, mb: 3 }}>Stories from the classroom</Typography>{feedback.length ? <Box sx={{ overflowX: 'auto', pb: 2, scrollbarWidth: 'thin' }}><Stack direction="row" spacing={2} sx={{ width: 'max-content', animation: feedback.length > 1 ? 'feedback-scroll 42s linear infinite' : 'none', '&:hover': { animationPlayState: 'paused' }, '&:focus-within': { animationPlayState: 'paused' }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>{[...feedback, ...(feedback.length > 1 ? feedback : [])].map((item, index) => <Card key={`${item.id}-${index}`} elevation={0} sx={{ width: { xs: 255, md: 285 }, height: 260, p: 2.5, borderRadius: 4, border: '1px solid #E8DDCB', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', transition: 'transform .2s, box-shadow .2s', '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 14px 30px rgba(23,40,64,.09)' } }}><><Typography sx={{ color: 'secondary.dark', fontSize: 28, lineHeight: 1 }}>“</Typography><Typography sx={{ color: 'text.secondary', lineHeight: 1.7, overflow: 'auto' }}>{item.message}</Typography></><Typography variant="body2" sx={{ fontWeight: 700 }}>{item.name || item.email || 'Anonymous'}</Typography></Card>)}</Stack></Box> : <Card elevation={0} sx={{ p: 3, borderRadius: 4, border: '1px solid #E8DDCB' }}><Typography sx={{ color: 'text.secondary' }}>We’ll feature real student and school feedback here when it is shared.</Typography></Card>}<Button href="/contact" sx={{ mt: 2 }}>Share feedback <ArrowForwardRounded sx={{ ml: 1 }} /></Button></Container></Box>

    <Box sx={{ py: { xs: 8, md: 11 } }}><Container maxWidth="md"><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>GOOD QUESTIONS</Typography><Typography component="h2" sx={{ fontSize: { xs: 34, md: 44 }, fontWeight: 700, mb: 3 }}>Frequently asked questions</Typography>{faqs.map(([question, answer]) => <Accordion key={question} elevation={0} sx={{ bgcolor: 'transparent', borderBottom: '1px solid #E8DDCB', '&:before': { display: 'none' } }}><AccordionSummary expandIcon={<ExpandMoreRounded />} aria-controls={`${question}-content`} id={`${question}-header`}><Typography sx={{ fontWeight: 700 }}>{question}</Typography></AccordionSummary><AccordionDetails><Typography sx={{ color: 'text.secondary', lineHeight: 1.75 }}>{answer}</Typography></AccordionDetails></Accordion>)}</Container></Box>
  </>
}

Home.getLayout = (page) => <MainLayout>{page}</MainLayout>
export default Home
