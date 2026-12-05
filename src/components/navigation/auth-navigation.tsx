import React, { FC } from 'react'
import Box from '@mui/material/Box'
import Link from 'next/link'
import { StyledButton } from '@/components/styled-button'

interface Props {
  onNavigate?: () => void
}

const AuthNavigation: FC<Props> = ({ onNavigate }) => {
  return (
    <Box>
      <Link href="/join" passHref>
        <a onClick={onNavigate} style={{ textDecoration: 'none' }}>
          <StyledButton
            disableHoverEffect={true}
            size="large"
            color="secondary"
          >
            Join Now
          </StyledButton>
        </a>
      </Link>
    </Box>
  )
}

export default AuthNavigation
