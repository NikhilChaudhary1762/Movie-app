// Public site URL used for canonical links, Open Graph and the sitemap.
// Override at build time with VITE_SITE_URL (no trailing slash).
export const SITE_URL = (
  import.meta.env.VITE_SITE_URL || 'https://movieflex98.onrender.com'
).replace(/\/+$/, '')

export const SITE_NAME = 'MovieFlex'

export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.svg`
