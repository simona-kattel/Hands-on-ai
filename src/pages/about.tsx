import React, { useEffect, useState } from 'react'
import { Box, Card, CardContent, Container, Dialog, Grid, IconButton, Typography } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

const team: Array<{ name: string; role: string; detail: string; photo?: string }> = [
  { name: 'Simona Kattel', role: 'Founder', detail: 'AI graduate with certificates in marketing and AI.', photo: '/images/mentors/simona%20pic.jpeg' },
  { name: 'Bidit Giri', role: 'Co-founder', detail: 'IBM-certified in AI training and currently studying for a bachelor’s degree in AI.' },
  { name: 'Pujan Gurung', role: 'Trainer', detail: 'Supports students as they explore AI through guided, hands-on activities.' },
  { name: 'Kanchan Chaudhari', role: 'Trainer', detail: 'Helps make new ideas approachable through collaborative learning.' },
]
const certificates: Record<string, string[]> = {
  'Simona Kattel': [
    '/images/mentors/simona.jpeg',
    '/images/mentors/simona%20(2).jpeg',
    '/images/mentors/simona%20(3).jpeg',
    '/images/mentors/simona%20(4).jpeg',
    '/images/mentors/simona%20(5).jpeg',
    '/images/mentors/simona%20(6).jpeg',
    '/images/mentors/simona%20(7).jpeg',
  ],
  'Bidit Giri': [
    '/images/mentors/bidit.jpeg',
    '/images/mentors/bidit%202.jpeg',
    '/images/mentors/bidit%203.jpeg',
    '/images/mentors/bidit%204.jpeg',
    '/images/mentors/bidit%205.jpeg',
    '/images/mentors/bidit%206.jpeg',
    '/images/mentors/bidit%207.jpeg',
  ],
}
const CertificateThumb: React.FC<{ src: string; member: string; index: number }> = ({ src, member, index }) => {
  const [loaded, setLoaded] = useState(true)
  return loaded ? <Box component="img" src={src} alt={member + ' certificate ' + index} onError={() => setLoaded(false)} sx={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span>+</span>
}
const CertificateGallery: React.FC<{ member: string; onOpen: (src: string) => void }> = ({ member, onOpen }) => <>
  <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 2, fontWeight: 600 }}>CERTIFICATES</Typography>
  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: .75, mt: .75 }}>
    {[1,2,3,4,5,6,7].map((index): JSX.Element => {
      const src = certificates[member]?.[index - 1]
      return <Box key={index} component="button" type="button" onClick={() => { if (src) onOpen(src) }} aria-label={'Open ' + member + ' certificate ' + index} disabled={!src} sx={{ aspectRatio: '1.25', border: '1px dashed #D4C9B8', borderRadius: 1.5, bgcolor: '#F8F4EC', color: 'text.secondary', cursor: src ? 'pointer' : 'default', fontSize: 11, overflow: 'hidden', p: 0, '&:hover': src ? { borderColor: 'secondary.main', bgcolor: '#F2E6D3' } : undefined }}><>{src ? <CertificateThumb src={src} member={member} index={index} /> : '+'}</></Box>
    })}
  </Box>
</>
const About: NextPageWithLayout = (): JSX.Element => {
  const [certificate, setCertificate] = useState<string | null>(null)
  useEffect(() => { const close = (event: KeyboardEvent): void => { if (event.key === 'Escape') setCertificate(null) }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close) }, [])
  return <>
    <Box sx={{ py: { xs: 7, md: 10 }, bgcolor: '#F5F5F7' }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 600, letterSpacing: 2 }}>ABOUT HANDS ON AI</Typography><Typography component="h1" sx={{ fontSize: 'clamp(40px, 5vw, 62px)', letterSpacing: '-.045em', lineHeight: 1.08, maxWidth: 930, mt: 2, mb: 3, fontWeight: 600 }}>Helping students in Grades 6–9 learn, understand, and build with AI.</Typography><Grid container spacing={4} alignItems="center"><Grid item xs={12} md={7}><Typography sx={{ fontSize: 16, lineHeight: 1.75, color: 'text.secondary' }}>Hands On AI is a Nepal-based initiative introducing students in Grades 6–9 to AI in a simple, practical, exciting, and responsible way.</Typography></Grid><Grid item xs={12} md={5}><Box sx={{ p: { xs: 3, md: 3.5 }, borderLeft: '4px solid', borderColor: 'secondary.main', bgcolor: '#F2E6D3', borderRadius: '0 24px 24px 0' }}><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 600, letterSpacing: 1.5 }}>OUR PHILOSOPHY</Typography><Typography sx={{ mt: 1, fontSize: { xs: 25, md: 31 }, lineHeight: 1.3, fontWeight: 600 }}>We don’t just learn about AI.<Box component="span" sx={{ display: 'block', color: 'secondary.dark' }}>We create with it.</Box></Typography><Typography sx={{ color: 'text.secondary', mt: 1.5, fontSize: 14, lineHeight: 1.65 }}>Curious minds turn ideas into action through exploration, teamwork, and practical creation.</Typography></Box></Grid></Grid></Container></Box>
    <Box sx={{ py: { xs: 7, md: 9 }, bgcolor: '#EFEFF1' }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 600, letterSpacing: 2 }}>THE PEOPLE BEHIND THE PROGRAM</Typography><Typography component="h2" sx={{ fontSize: { xs: 32, md: 42 }, mb: 1, fontWeight: 600 }}>Meet our team</Typography><Typography sx={{ color: 'text.secondary', maxWidth: 650, mb: 3 }}>A team committed to making AI education engaging, useful, and accessible.</Typography><Grid container spacing={2}>{team.map((member): JSX.Element => <Grid item xs={12} sm={6} key={member.name}><Card elevation={0} sx={{ height: '100%', borderRadius: 4, border: '1px solid rgba(23,40,64,.08)' }}><CardContent sx={{ p: 2.5 }}>{member.photo && <Box component="img" src={member.photo} alt={member.name} sx={{ width: 76, height: 76, borderRadius: '50%', objectFit: 'cover', mb: 1.5 }} />}<Typography component="h3" sx={{ fontSize: 20, fontWeight: 600 }}>{member.name}</Typography><Typography sx={{ color: 'secondary.dark', fontWeight: 600 }}>{member.role}</Typography><Typography sx={{ color: 'text.secondary', mt: 1, fontSize: 14 }}>{member.detail}</Typography><CertificateGallery member={member.name} onOpen={setCertificate} /></CardContent></Card></Grid>)}</Grid></Container></Box>
    <Dialog open={Boolean(certificate)} onClose={() => setCertificate(null)} maxWidth="md"><Box sx={{ position: 'relative', p: 2, bgcolor: '#0D192B' }}><IconButton onClick={() => setCertificate(null)} aria-label="Close certificate" sx={{ position: 'absolute', right: 8, top: 8, zIndex: 1, color: 'white', bgcolor: 'rgba(0,0,0,.5)' }}><CloseRounded /></IconButton>{certificate && <Box component="img" src={certificate} alt="Team member certificate" onError={(event: React.SyntheticEvent<HTMLImageElement>) => { event.currentTarget.style.display = 'none' }} sx={{ display: 'block', maxWidth: 'min(80vw, 900px)', maxHeight: '80vh', objectFit: 'contain', bgcolor: '#F8F4EC' }} />}</Box></Dialog>
    <Box sx={{ py: { xs: 7, md: 9 } }}><Container maxWidth="lg"><Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 600, letterSpacing: 2 }}>WHAT GUIDES US</Typography><Typography component="h2" sx={{ fontSize: { xs: 32, md: 42 }, fontWeight: 600, mb: 3 }}>A thoughtful way to learn</Typography><Grid container spacing={2}>{[['Make it practical', 'Students learn by experimenting with real tools and turning ideas into things they can share.'], ['Keep curiosity central', 'Clear explanations and playful exploration help make a fast-changing subject approachable.'], ['Use AI responsibly', 'Critical thinking, privacy, fact-checking, and thoughtful choices belong in every AI lesson.']].map(([title, text], i): JSX.Element => <Grid item xs={12} md={4} key={title}><Card elevation={0} sx={{ height: '100%', borderRadius: 4, bgcolor: i === 1 ? 'primary.main' : 'background.paper', color: i === 1 ? 'primary.contrastText' : 'text.primary', border: i === 1 ? 0 : '1px solid #EAE3D8' }}><CardContent sx={{ p: 3 }}><Typography sx={{ color: 'secondary.dark', fontWeight: 700, mb: 1 }}>0{i + 1}</Typography><Typography component="h3" sx={{ fontSize: 21, fontWeight: 600, mb: 1 }}>{title}</Typography><Typography sx={{ lineHeight: 1.7, opacity: .78 }}>{text}</Typography></CardContent></Card></Grid>)}</Grid></Container></Box>
  </>
}
About.getLayout = (page) => <MainLayout>{page}</MainLayout>
export default About





