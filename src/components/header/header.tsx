import React, { FC, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from 'next/link'
import Container from '@mui/material/Container'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import { Logo } from '@/components/logo'
import { Navigation } from '@/components/navigation'
import { useTheme } from '@mui/material/styles'
import Menu from '@mui/icons-material/Menu'
import Close from '@mui/icons-material/Close'

const Header: FC = () => {
  const [visibleMenu, setVisibleMenu] = useState<boolean>(false)
  const { breakpoints } = useTheme()
  const matchMobileView = useMediaQuery(breakpoints.down('md'))

  return (
    <Box component="header" sx={{ backgroundColor: 'rgba(23,40,64,.94)', color: 'primary.contrastText', position: 'sticky', top: 0, zIndex: 20, boxShadow: '0 1px 0 rgba(255,255,255,.12)', backdropFilter: 'saturate(180%) blur(18px)', WebkitBackdropFilter: 'saturate(180%) blur(18px)' }}>
      <Container sx={{ py: { xs: 1.25, md: 1.5 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo />
          <Box sx={{ ml: 'auto', display: { xs: 'inline-flex', md: 'none' } }}>
            <IconButton aria-label={visibleMenu ? 'Close menu' : 'Open menu'} onClick={() => setVisibleMenu(!visibleMenu)}>
              {visibleMenu ? <Close /> : <Menu />}
            </IconButton>
          </Box>
          <Box
            sx={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexDirection: { xs: 'column', md: 'row' },

              transition: (theme) => theme.transitions.create(['top'], { duration: 260 }),
              ...(matchMobileView && {
                py: 10,
                px: 3,
                backgroundColor: 'primary.main',
                zIndex: 'appBar',
                position: 'fixed',
                height: '100vh',
                top: visibleMenu ? 0 : '-120vh',
                left: 0,
              }),
            }}
          >
            <Box /> {/* Magic space */}
            <Navigation onNavigate={() => setVisibleMenu(false)} />
            <Box sx={{ display: 'flex', alignItems: 'center', flexDirection: { xs: 'column', md: 'row' }, gap: { xs: 2, md: 1.5 } }}>
              <Box component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" sx={{ color: 'primary.contrastText', textDecoration: 'none', fontWeight: 500, fontSize: { xs: '1rem', md: '.88rem' }, opacity: .86, '&:hover': { opacity: 1, color: 'secondary.light' } }}>WhatsApp +977 9761806844</Box>
              <Link href="/join" passHref><Button component="a" onClick={() => setVisibleMenu(false)} variant="contained" color="secondary" size="medium" sx={{ borderRadius: 99, px: 2.5, py: 1.1, fontWeight: 700, boxShadow: '0 5px 18px rgba(223,187,138,.24)', transition: 'transform .2s, box-shadow .2s', '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 9px 24px rgba(223,187,138,.34)' }, '&:active': { transform: 'scale(.98)' }, '&:focus-visible': { outline: '3px solid #FFFDF8', outlineOffset: 3 } }}>Join Us</Button></Link>
            </Box>
            {visibleMenu && matchMobileView && (
              <IconButton
                sx={{
                  position: 'fixed',
                  top: 10,
                  right: 10,
                }}
                onClick={() => setVisibleMenu(!visibleMenu)}
              >
                <Close />
              </IconButton>
            )}
          </Box>
        </Box>
      </Container>
    </Box>
  )
}

export default Header
