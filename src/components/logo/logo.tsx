import React, { FC } from 'react'
import Link from 'next/link'
import { Box } from '@mui/material'

interface Props {
  onClick?: () => void
  variant?: 'primary' | 'secondary'
}

const Logo: FC<Props> = ({ onClick }) => {
  return (
    <Link href="/" passHref>
      <Box
        component="a"
        onClick={onClick}
        sx={{
          display: 'flex',
          alignItems: 'center',
          textDecoration: 'none',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/logo.png"
          alt="Hands On AI"
          style={{ display: 'block', height: 52, width: 'auto', borderRadius: 6, objectFit: 'contain' }}
        />
      </Box>
    </Link>
  )
}

Logo.defaultProps = {
  variant: 'primary',
}

export default Logo
