import React, { FC } from 'react'
import Box from '@mui/material/Box'
import Link from 'next/link'
import MuiLink from '@mui/material/Link'
import { useRouter } from 'next/router'
import { navigations } from './navigation.data'

interface Props {
  onNavigate?: () => void
}

const Navigation: FC<Props> = ({ onNavigate }) => {
  const router = useRouter()
  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' } }}>
      {navigations.map(({ path: destination, label }) => (
        <Link href={destination} passHref key={destination}>
          <MuiLink
            component="a"
            onClick={onNavigate}
            sx={{
              position: 'relative',
              color: 'primary.contrastText',
              textDecoration: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              px: { xs: 0, md: 2.25 },
              mb: { xs: 3, md: 0 },
              fontSize: { xs: '1.2rem', md: 'inherit' },
              opacity: router.pathname === destination ? 1 : 0.78,
              '&:after': {
                content: '""',
                position: 'absolute',
                left: { xs: '50%', md: 18 },
                right: { xs: '50%', md: 18 },
                bottom: { xs: -8, md: -10 },
                height: 2,
                backgroundColor: 'secondary.main',
                transform: router.pathname === destination ? 'scaleX(1)' : 'scaleX(0)',
                transition: 'transform 180ms ease',
              },
              '&:hover': {
                color: 'secondary.light',
                opacity: 1,
                '&:after': { transform: 'scaleX(1)' },
              },
            }}
          >
            {label}
          </MuiLink>
        </Link>
      ))}
    </Box>
  )
}

export default Navigation
