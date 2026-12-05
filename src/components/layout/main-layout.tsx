import React, { FC, ReactNode } from 'react'
import Box from '@mui/material/Box'
import { Footer } from '@/components/footer'
import { Header } from '@/components/header'
import ScrollReveal from './scroll-reveal'

interface Props {
  children: ReactNode
}

const MainLayout: FC<Props> = ({ children }) => {
  return (
    <Box component="main">
      <Header />
      <ScrollReveal>{children}</ScrollReveal>
      <Footer />
    </Box>
  )
}

export default MainLayout
