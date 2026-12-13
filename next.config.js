/** @type {import('next').NextConfig} */
const imageDomains = []
if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
  try { imageDomains.push(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname) } catch { /* Ignore invalid optional image host configuration. */ }
}

const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: imageDomains,
    formats: ['image/webp'],
    minimumCacheTTL: 86400,
  },
}

module.exports = nextConfig
