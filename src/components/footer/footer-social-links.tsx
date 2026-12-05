import React, { FC } from 'react'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Facebook from '@mui/icons-material/Facebook'
import LinkedIn from '@mui/icons-material/LinkedIn'
import MusicNote from '@mui/icons-material/MusicNote'
import Instagram from '@mui/icons-material/Instagram'
import YouTube from '@mui/icons-material/YouTube'

const socialLinks = [
  { name: 'Instagram', link: process.env.NEXT_PUBLIC_INSTAGRAM_URL || '' },
  { name: 'YouTube', link: process.env.NEXT_PUBLIC_YOUTUBE_URL || '' },
  { name: 'TikTok', link: process.env.NEXT_PUBLIC_TIKTOK_URL || '' },
  { name: 'Facebook', link: process.env.NEXT_PUBLIC_FACEBOOK_URL || '' },
  { name: 'LinkedIn', link: process.env.NEXT_PUBLIC_LINKEDIN_URL || '' },
]
const SocialLinkItem: FC<{ item: typeof socialLinks[number] }> = ({ item }) => <Box component="li" sx={{ display: 'inline-block', mr: .5 }}><Link target={item.link ? '_blank' : undefined} rel={item.link ? 'noreferrer' : undefined} aria-label={item.name} aria-disabled={!item.link} href={item.link || undefined} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, borderRadius: '50%', color: 'inherit', opacity: item.link ? 1 : .5, cursor: item.link ? 'pointer' : 'default', '&:hover': { backgroundColor: 'secondary.main' } }}>{item.name === 'Instagram' ? <Instagram /> : item.name === 'YouTube' ? <YouTube /> : item.name === 'Facebook' ? <Facebook /> : item.name === 'LinkedIn' ? <LinkedIn /> : <MusicNote />}</Link></Box>
const SocialLinks: FC = () => <Box sx={{ ml: -1 }}><Box component="ul" sx={{ m: 0, p: 0, lineHeight: 0, borderRadius: 3, listStyle: 'none' }}>{socialLinks.map((item) => <SocialLinkItem key={item.name} item={item} />)}</Box></Box>
export default SocialLinks
export { socialLinks }
