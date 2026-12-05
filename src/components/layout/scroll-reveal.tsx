import React, { FC, ReactNode, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'

const ScrollReveal: FC<{ children: ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || !('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { threshold: 0.08, rootMargin: '0px 0px -35px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return <Box ref={ref} className={visible ? 'scroll-reveal is-visible' : 'scroll-reveal'}>{children}</Box>
}

export default ScrollReveal
