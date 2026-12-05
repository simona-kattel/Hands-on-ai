import React, { FC } from 'react'
import Box from '@mui/material/Box'
import Grid from '@mui/material/Grid'
import Container from '@mui/material/Container'
import Typography from '@mui/material/Typography'
import { FooterNavigation, FooterSocialLinks } from '@/components/footer'
import Link from 'next/link'

const Footer: FC = () => {
  return (
    <Box
      component="footer"
      sx={{ backgroundColor: 'primary.dark', py: { xs: 5, md: 6 }, color: 'primary.contrastText' }}
    >
      <Container>
        <Grid container spacing={1}>
          <Grid item xs={12} md={5}>
            <Box sx={{ width: { xs: '100%', md: 360 }, mb: { xs: 3, md: 0 } }}>
              <Typography component="h2" variant="h2" sx={{ mb: 2 }}>
                Hands on AI
              </Typography>
              <Typography variant="subtitle1" sx={{ letterSpacing: 1, mb: 2 }}>
                AI simplified. Creative, thoughtful AI learning for students in Grades 6–9.
              </Typography>
              <FooterSocialLinks />
              <Typography sx={{ mt: 2, opacity: .82, lineHeight: 1.7 }}>Practical, creative AI learning for the next generation.</Typography>
              <Typography sx={{ mt: 2 }}><Box component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" sx={{ color: 'secondary.light', fontWeight: 700, textDecoration: 'none' }}>WhatsApp +977 9761806844</Box></Typography>
            </Box>
          </Grid>
          <Grid item xs={12} md={7}>
            <FooterNavigation />
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={6}><Typography sx={{ fontWeight: 800, mb: 1 }}>Programs</Typography><Link href="/#programs" passHref><a style={{ color: 'inherit' }}>Workshop plans</a></Link></Grid>
              <Grid item xs={6}><Typography sx={{ fontWeight: 800, mb: 1 }}>Get in touch</Typography><Link href="/contact" passHref><a style={{ color: 'inherit' }}>Contact us</a></Link><br /><Link href="/contact#book-us" passHref><a style={{ color: 'inherit' }}>Book a workshop</a></Link></Grid>
            </Grid>
            <Typography variant="body2" sx={{ mt: 4, opacity: .65 }}>© {new Date().getFullYear()} Hands On AI. Learn AI. Create with AI. Build the future.</Typography>
          </Grid>
        </Grid>
      </Container>
    </Box>
  )
}

export default Footer
