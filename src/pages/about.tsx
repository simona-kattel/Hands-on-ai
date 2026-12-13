import React, { useState } from 'react'
import Image from 'next/image'
import { Box, Button, Card, CardContent, Container, Dialog, Grid, IconButton, Stack, Typography } from '@mui/material'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded'
import VerifiedRounded from '@mui/icons-material/VerifiedRounded'
import { NextPageWithLayout } from '@/interfaces/layout'
import { MainLayout } from '@/components/layout'

const faculty = [
  {
    name: 'Simona Kattel',
    title: 'Founder · AI tutor',
    photo: '/images/mentors/simona%20pic.jpeg',
    intro: 'A curious, creative AI educator who helps young people turn big questions into confident, hands-on experiments.',
    providers: ['Simplilearn', 'Hugging Face', 'AWS', 'Vivekanand Business School', 'Alison', 'Kaggle'],
    linkedin: 'https://www.linkedin.com/in/simona-kattel-b90a152a5/',
    certificates: [
      { src: '/images/mentors/simona%20(7).jpeg', name: 'AI Agents for Beginners', issuer: 'Simplilearn' },
      { src: '/images/mentors/simona%20(5).jpeg', name: 'Fundamentals of LLMs', issuer: 'Hugging Face' },
      { src: '/images/mentors/simona%20(6).jpeg', name: 'Planning a Machine Learning Project', issuer: 'AWS' },
      { src: '/images/mentors/simona%20(2).jpeg', name: 'Visual Analytics Workshop', issuer: 'Vivekanand Business School' },
      { src: '/images/mentors/simona%20(3).jpeg', name: 'Early Childhood Behavioral & Psychological Disorders', issuer: 'Alison' },
      { src: '/images/mentors/simona%20(4).jpeg', name: 'Pandas', issuer: 'Kaggle' },
      { src: '/images/mentors/simona.jpeg', name: 'Image Generation Internship', issuer: 'Danson Solutions' },
    ],
  },
  {
    name: 'Bidit Giri',
    title: 'Co-founder · AI tutor',
    initials: 'BG',
    intro: 'An AI builder who brings real-world curiosity about generative AI and software into every lesson.',
    providers: ['OpenAI Academy', 'Claude Academy', 'IBM SkillsBuild', 'AWS', 'Google Cloud', 'Simplilearn', 'Kaggle', 'Le Wagon'],
    linkedin: 'https://www.linkedin.com/in/bidit-giri-948345309/',
    certificates: [
      { src: '/images/mentors/bidit.jpeg', name: 'Artificial Intelligence Fundamentals', issuer: 'IBM SkillsBuild' },
      { src: '/images/mentors/bidit%202.jpeg', name: 'AI Chips: Trainium and Inferentia Fundamentals', issuer: 'AWS' },
      { src: '/images/mentors/bidit%203.jpeg', name: 'Introduction to Generative AI', issuer: 'Google Cloud' },
      { src: '/images/mentors/bidit%204.jpeg', name: 'Planning a Machine Learning Project', issuer: 'AWS' },
      { src: '/images/mentors/bidit%205.jpeg', name: 'AI Agents for Beginners', issuer: 'Simplilearn' },
      { src: '/images/mentors/bidit%206.jpeg', name: 'Intro to AI Ethics', issuer: 'Kaggle' },
      { src: '/images/mentors/bidit%207.jpeg', name: 'Intro to Git & GitHub', issuer: 'Le Wagon' },
      { src: '/images/mentors/bidit%208.png', name: 'AI for Educators', issuer: 'OpenAI Academy' },
      { src: '/images/mentors/bidit%209.png', name: 'Agents and Workflows', issuer: 'OpenAI Academy' },
      { src: '/images/mentors/bidit%2010.jpg', name: 'Building Effective Human-Agent Teams (Beta)', issuer: 'Claude Academy' },
    ],
  },
]

const providerIcons: Record<string, { src: string }> = {
  'OpenAI Academy': { src: '/images/brands/openai.svg' },
  'Claude Academy': { src: '/images/brands/anthropic.svg' },
  'IBM SkillsBuild': { src: '/images/brands/ibm.svg' },
  AWS: { src: '/images/brands/aws.svg' },
  'Google Cloud': { src: '/images/brands/google-cloud.svg' },
  Simplilearn: { src: '/images/brands/simplilearn.jpg' },
  Kaggle: { src: '/images/brands/kaggle.svg' },
  'Hugging Face': { src: '/images/brands/hugging-face.svg' },
  Alison: { src: '/images/brands/alison.png' },
  'Le Wagon': { src: '/images/brands/le-wagon.jpg' },
  'Vivekanand Business School': { src: '/images/brands/vbs.png' },
}
const providerFallbacks: Record<string, string> = {
  'OpenAI Academy': '◎', 'Claude Academy': '✳', 'IBM SkillsBuild': 'IBM', AWS: 'aws', 'Google Cloud': 'G',
  Simplilearn: 'S', Kaggle: 'K', 'Hugging Face': '🤗', Alison: 'A', 'Le Wagon': 'W', 'Vivekanand Business School': 'VBS',
}
const ProviderIcon: React.FC<{ provider: string }> = ({ provider }) => {
  const [failed, setFailed] = useState(false)
  const icon = providerIcons[provider]
  if (!icon || failed) return <Typography aria-hidden="true" sx={{ color: '#263D59', fontWeight: 800, fontSize: (providerFallbacks[provider] || '').length > 2 ? 11 : 19 }}>{providerFallbacks[provider] || provider.slice(0, 1)}</Typography>
  return <Box component="img" src={icon.src} alt="" aria-hidden="true" onError={() => setFailed(true)} sx={{ width: icon.src.endsWith('.svg') ? 27 : 42, height: 26, objectFit: 'contain' }} />
}

const About: NextPageWithLayout = (): JSX.Element => {
  const [certificate, setCertificate] = useState<{ src: string; name: string; issuer: string } | null>(null)
  return <>
    <Box sx={{ py: { xs: 8, md: 13 }, bgcolor: '#F5F5F7', overflow: 'hidden' }}>
      <Container maxWidth="lg">
        <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>ABOUT HANDS ON AI · NEPAL</Typography>
        <Grid container spacing={{ xs: 4, md: 7 }} alignItems="end" sx={{ mt: 1 }}>
          <Grid item xs={12} md={8}>
            <Typography component="h1" sx={{ fontSize: 'clamp(42px, 6.3vw, 76px)', letterSpacing: '-.055em', lineHeight: 1.02, fontWeight: 650, maxWidth: 880 }}>Learn from people who <Box component="span" sx={{ color: 'secondary.dark' }}>build with AI.</Box></Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography sx={{ color: 'text.secondary', lineHeight: 1.8, fontSize: 17 }}>We are founders, tutors, and lifelong learners. We bring our own experiments, training, and hard-won questions into the classroom—so students can explore AI with confidence and care.</Typography>
          </Grid>
        </Grid>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: { xs: 4, md: 6 }, color: 'text.secondary' }}><VerifiedRounded sx={{ color: 'secondary.dark' }} /><Typography variant="body2" sx={{ fontWeight: 600 }}>Small team. Real credentials. Learning led by the people who built the program.</Typography></Stack>
      </Container>
    </Box>

    <Box id="teachers" sx={{ py: { xs: 7, md: 11 }, bgcolor: 'background.paper' }}>
      <Container maxWidth="lg">
        <Typography variant="overline" sx={{ color: 'secondary.dark', fontWeight: 700, letterSpacing: 2 }}>MEET YOUR TUTORS</Typography>
        <Typography component="h2" sx={{ fontSize: { xs: 34, md: 48 }, letterSpacing: '-.04em', fontWeight: 650, mt: .7 }}>The people in your corner.</Typography>
        <Typography sx={{ color: 'text.secondary', maxWidth: 650, mt: 1.25, mb: 4 }}>Both founders teach. Students learn directly from practitioners who keep learning, keep building, and make room for every question.</Typography>

        <Stack spacing={3}>
          {faculty.map((person, personIndex) => <Card key={person.name} elevation={0} sx={{ overflow: 'hidden', borderRadius: 5, border: '1px solid #E8E5DF', bgcolor: personIndex === 0 ? '#FBFAF7' : '#F6F7F8', animation: 'faculty-arrive 700ms cubic-bezier(.2,.7,.2,1) both', animationDelay: `${personIndex * 140}ms`, transition: 'transform .25s ease, box-shadow .25s ease, border-color .25s ease', '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 18px 48px rgba(23,40,64,.09)', borderColor: '#D5C7B1' }, '@keyframes faculty-arrive': { from: { opacity: 0, transform: 'translateY(18px)' }, to: { opacity: 1, transform: 'translateY(0)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none', transition: 'none', '&:hover': { transform: 'none' } } }}>
            <Grid container>
              <Grid item xs={12} md={4} sx={{ order: { xs: 1, md: personIndex % 2 === 0 ? 1 : 2 } }}>
                <Box sx={{ minHeight: { xs: 290, sm: 330, md: '100%' }, display: 'grid', placeItems: 'center', p: { xs: 3, md: 4 }, bgcolor: personIndex === 0 ? '#EEE8DE' : '#E8ECF0' }}>
                  <Box sx={{ width: { xs: 210, sm: 235, md: 260 }, aspectRatio: '1 / 1', position: 'relative', overflow: 'hidden', borderRadius: '50%', bgcolor: 'white', border: '7px solid rgba(255,255,255,.88)', boxShadow: '0 16px 42px rgba(23,40,64,.16)', transition: 'transform .35s cubic-bezier(.2,.7,.2,1)', '&:hover': { transform: 'scale(1.035)' }, '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } } }}>
                    {person.photo ? <Image src={person.photo} alt={`${person.name}, ${person.title}`} layout="fill" sizes="260px" quality={95} priority={personIndex === 0} style={{ objectFit: 'cover', objectPosition: 'center 38%' }} /> : <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'radial-gradient(circle at 55% 28%, #FFFFFF 0, transparent 36%), linear-gradient(145deg,#DCE6ED,#C7D2DF)' }}><Typography sx={{ fontSize: 82, lineHeight: 1, letterSpacing: '-.08em', fontWeight: 700, color: '#263D59', opacity: .78 }}>{person.initials}</Typography></Box>}
                  </Box>
                </Box>
              </Grid>
              <Grid item xs={12} md={8} sx={{ order: { xs: 2, md: personIndex % 2 === 0 ? 2 : 1 } }}>
                <CardContent sx={{ p: { xs: 2.5, md: 4 }, '&:last-child': { pb: { xs: 2.5, md: 4 } } }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1}>
                    <Box><Typography component="h3" sx={{ fontSize: { xs: 30, md: 38 }, letterSpacing: '-.04em', fontWeight: 650 }}>{person.name}</Typography><Typography sx={{ color: 'secondary.dark', fontWeight: 700, mt: .3 }}>{person.title}</Typography></Box>
                    <Button href={person.linkedin} target="_blank" rel="noreferrer" variant="outlined" endIcon={<OpenInNewRounded />} sx={{ minHeight: 44, alignSelf: { xs: 'flex-start', sm: 'auto' } }}>LinkedIn profile</Button>
                  </Stack>
                  <Typography sx={{ color: 'text.secondary', lineHeight: 1.75, mt: 2, maxWidth: 740 }}>{person.intro}</Typography>
                  <Box sx={{ mt: 2.5 }}>
                    <Typography variant="subtitle2" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '.02em' }}>Certifications</Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mt: 1 }}>
                      {person.providers.map((provider) => {
                        return <Box key={provider} role="img" aria-label={`Certification issuer: ${provider}`} title={provider} sx={{ width: { xs: 92, sm: 104 }, minHeight: 72, px: 1, py: .8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: .5, borderRadius: 2, bgcolor: 'white', border: '1px solid #E8E5DF', transition: 'transform .18s ease, box-shadow .18s ease', '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 5px 14px rgba(23,40,64,.09)' }, '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } } }}>
                          <ProviderIcon provider={provider} />
                          <Typography aria-hidden="true" variant="caption" sx={{ fontSize: 10, lineHeight: 1.15, fontWeight: 600, color: 'text.secondary', textAlign: 'center' }}>{provider}</Typography>
                        </Box>
                      })}
                    </Box>
                  </Box>
                  <Box sx={{ mt: 3 }}>
                    <Typography variant="overline" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 1.5 }}>OPEN A CERTIFICATE</Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' }, gap: 1.25, mt: 1 }}>
                      {person.certificates.map((item) => <Box key={item.name} component="button" type="button" onClick={() => setCertificate(item)} aria-label={`View ${person.name}'s ${item.name} certificate`} sx={{ textAlign: 'left', border: '1px solid #E4E0D9', borderRadius: 2.5, bgcolor: 'white', overflow: 'hidden', p: 0, cursor: 'pointer', minWidth: 0, transition: 'transform .18s ease, box-shadow .18s ease', '&:hover, &:focus-visible': { transform: 'translateY(-2px)', boxShadow: '0 8px 20px rgba(23,40,64,.12)', outline: '2px solid #B78B52', outlineOffset: 2 }, '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover, &:focus-visible': { transform: 'none' } } }}>
                        <Box sx={{ position: 'relative', height: { xs: 84, sm: 96 }, bgcolor: '#F6F4F0' }}><Image src={item.src} alt="" layout="fill" sizes="(max-width: 600px) 45vw, 20vw" style={{ objectFit: 'contain', padding: 5 }} /></Box>
                        <Box sx={{ p: 1 }}><Typography variant="caption" sx={{ display: 'block', fontWeight: 700, lineHeight: 1.35 }}>{item.name}</Typography><Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: .35 }}>{item.issuer}</Typography></Box>
                      </Box>)}
                    </Box>
                  </Box>
                </CardContent>
              </Grid>
            </Grid>
          </Card>)}
        </Stack>
      </Container>
    </Box>

    <Box sx={{ py: { xs: 7, md: 10 }, bgcolor: '#172840', color: 'white' }}>
      <Container maxWidth="lg">
        <Typography variant="overline" sx={{ color: 'secondary.light', fontWeight: 700, letterSpacing: 2 }}>EXPERIENCE & PRACTICE</Typography>
        <Typography component="h2" sx={{ fontSize: { xs: 34, md: 46 }, letterSpacing: '-.04em', fontWeight: 650, mt: .7, mb: 1 }}>Learning that reaches beyond the classroom.</Typography>
        <Typography sx={{ maxWidth: 690, color: 'rgba(255,255,255,.72)', lineHeight: 1.75, mb: 4 }}>Their work connects AI research and real tools with the patience and care good teaching requires.</Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}><Box sx={{ height: '100%', p: { xs: 2.5, md: 3.5 }, border: '1px solid rgba(255,255,255,.16)', borderRadius: 4, bgcolor: 'rgba(255,255,255,.045)' }}>
            <Typography variant="overline" sx={{ color: 'secondary.light', fontWeight: 700 }}>SIMONA KATTEL</Typography>
            <Typography component="h3" sx={{ fontSize: 23, fontWeight: 700, mt: .6, mb: 2 }}>AI research, creative tools & learner wellbeing</Typography>
            {[['AI Intern', 'Bravos International'], ['Image Generation Intern', 'Danson Solutions · Nov 2024 – Apr 2025'], ['AI Researcher', 'ChimpVine Global · Nov 2024 – Mar 2025'], ['Marketing', 'SamOira · Sep 2025 – Jan 2026']].map(([role, place]) => <Box key={role} sx={{ display: 'grid', gridTemplateColumns: '10px 1fr', gap: 1.25, py: 1.1, borderTop: '1px solid rgba(255,255,255,.12)' }}><Box sx={{ width: 8, height: 8, mt: .75, borderRadius: '50%', bgcolor: 'secondary.light' }} /><Box><Typography sx={{ fontWeight: 700, lineHeight: 1.4 }}>{role}</Typography><Typography variant="body2" sx={{ color: 'rgba(255,255,255,.68)' }}>{place}</Typography></Box></Box>)}
            <Typography variant="caption" sx={{ display: 'block', color: 'rgba(255,255,255,.5)', mt: 1 }}>Experience and dates reflect publicly available profile details and certificates.</Typography>
          </Box></Grid>
          <Grid item xs={12} md={6}><Box sx={{ height: '100%', p: { xs: 2.5, md: 3.5 }, border: '1px solid rgba(255,255,255,.16)', borderRadius: 4, bgcolor: 'rgba(255,255,255,.045)' }}>
            <Typography variant="overline" sx={{ color: 'secondary.light', fontWeight: 700 }}>BIDIT GIRI</Typography>
            <Typography component="h3" sx={{ fontSize: 23, fontWeight: 700, mt: .6, mb: 2 }}>Building with generative AI</Typography>
            <Typography sx={{ color: 'rgba(255,255,255,.78)', lineHeight: 1.75 }}>Bidit’s work explores large language models and generative AI through practical software experiences. His hands-on toolkit includes LangChain, Ollama, Python, SQL, and React—bringing a builder’s perspective to project-based teaching.</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 2.5 }}>{['LLMs', 'LangChain', 'Ollama', 'Python', 'SQL', 'React'].map((skill) => <Box key={skill} sx={{ borderRadius: 99, px: 1.25, py: .55, border: '1px solid rgba(255,255,255,.2)' }}><Typography variant="body2">{skill}</Typography></Box>)}</Stack>
            <Typography variant="caption" sx={{ display: 'block', color: 'rgba(255,255,255,.5)', mt: 2.5 }}>Based on Bidit’s public professional profile and portfolio.</Typography>
          </Box></Grid>
        </Grid>
        <Button href="/contact#book-us" variant="contained" endIcon={<ArrowForwardRounded />} sx={{ mt: 4, minHeight: 48 }}>Bring a hands-on AI workshop to your school</Button>
      </Container>
    </Box>

    <Dialog open={Boolean(certificate)} onClose={() => setCertificate(null)} maxWidth="md" fullWidth aria-labelledby="certificate-dialog-title" PaperProps={{ sx: { borderRadius: 4, overflow: 'hidden' } }}>
      <Box sx={{ position: 'relative', bgcolor: '#F7F5F1', p: { xs: 1.5, sm: 3 } }}>
        <IconButton onClick={() => setCertificate(null)} aria-label="Close certificate" sx={{ position: 'absolute', right: 10, top: 10, zIndex: 1, bgcolor: 'rgba(255,255,255,.92)', minWidth: 44, minHeight: 44 }}><CloseRounded /></IconButton>
        {certificate && <><Typography id="certificate-dialog-title" sx={{ fontWeight: 700, mb: 1 }}>{certificate.name} · {certificate.issuer}</Typography><Box sx={{ position: 'relative', width: '100%', height: 'min(70vh, 720px)' }}><Image src={certificate.src} alt={`${certificate.name} certificate`} layout="fill" sizes="90vw" style={{ objectFit: 'contain' }} /></Box></>}
      </Box>
    </Dialog>
  </>
}

About.getLayout = (page) => <MainLayout>{page}</MainLayout>
export default About
