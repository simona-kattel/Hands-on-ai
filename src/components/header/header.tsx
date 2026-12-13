import React, { FC, useEffect, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Avatar from '@mui/material/Avatar'
import MenuItem from '@mui/material/MenuItem'
import MenuPopover from '@mui/material/Menu'
import Link from 'next/link'
import Container from '@mui/material/Container'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import { Logo } from '@/components/logo'
import { Navigation } from '@/components/navigation'
import { useTheme } from '@mui/material/styles'
import Menu from '@mui/icons-material/Menu'
import Close from '@mui/icons-material/Close'
import WhatsApp from '@mui/icons-material/WhatsApp'
import { useRouter } from 'next/router'

type Account = { name: string; email: string; roles: string[] }

const Header: FC = () => {
  const [visibleMenu, setVisibleMenu] = useState<boolean>(false)
  const [account, setAccount] = useState<Account | null>(null)
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null)
  const { breakpoints } = useTheme()
  const router = useRouter()
  const matchMobileView = useMediaQuery(breakpoints.down('md'))

  useEffect(() => {
    let active = true
    fetch('/api/auth/me').then(async (response) => {
      if (!response.ok) { if (active) setAccount(null); return }
      const data = await response.json()
      if (active) setAccount({ name: data.profile?.full_name || '', email: data.profile?.email || data.user?.email || '', roles: data.roles || [] })
    }).catch(() => { if (active) setAccount(null) })
    return () => { active = false }
  }, [router.asPath])

  const signOut = async (): Promise<void> => {
    await fetch('/api/auth/logout', { method: 'POST' })
    setAccountAnchor(null)
    setAccount(null)
    setVisibleMenu(false)
    await router.push('/')
  }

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
              <IconButton component="a" href="https://wa.me/9779761806844" target="_blank" rel="noreferrer" aria-label="Contact us on WhatsApp" sx={{ color: 'primary.contrastText', '&:hover': { color: 'secondary.light' } }}><WhatsApp /></IconButton>
              {account ? <>
                <IconButton aria-label="Open account menu" aria-controls={accountAnchor ? 'account-menu' : undefined} aria-haspopup="true" onClick={(event) => setAccountAnchor(event.currentTarget)} sx={{ p: .25 }}>
                  <Avatar sx={{ width: 38, height: 38, bgcolor: 'secondary.main', color: 'primary.main', fontWeight: 700 }}>{(account.name || account.email || 'A').trim().charAt(0).toUpperCase()}</Avatar>
                </IconButton>
                <MenuPopover id="account-menu" anchorEl={accountAnchor} open={Boolean(accountAnchor)} onClose={() => setAccountAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
                  {account.roles.some((role) => ['ADMIN', 'SUPER_ADMIN'].includes(role)) && <MenuItem component="a" href={account.roles.includes('SUPER_ADMIN') ? '/superadmin' : '/admin'} onClick={() => { setAccountAnchor(null); setVisibleMenu(false) }}>Admin dashboard</MenuItem>}
                  <MenuItem component="a" href="/profile#courses" onClick={() => { setAccountAnchor(null); setVisibleMenu(false) }}>My courses</MenuItem>
                  <MenuItem component="a" href="/profile#certificates" onClick={() => { setAccountAnchor(null); setVisibleMenu(false) }}>My certificates</MenuItem>
                  <MenuItem onClick={() => void signOut()}>Sign out</MenuItem>
                </MenuPopover>
              </> : <Link href="/sign-in" passHref><Button component="a" onClick={() => setVisibleMenu(false)} variant="outlined" size="medium" sx={{ color: 'primary.contrastText', borderColor: 'rgba(255,255,255,.5)', borderRadius: 99, px: 2.2, '&:hover': { borderColor: 'secondary.light', color: 'secondary.light' } }}>Sign in</Button></Link>}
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
