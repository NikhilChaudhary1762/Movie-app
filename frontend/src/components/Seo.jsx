import { useEffect } from 'react'
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from '../config'

function setMeta(key, content, attribute = 'name') {
  if (content === undefined || content === null || content === '') return
  let el = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attribute, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
}

const clip = (text, max = 160) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

/**
 * Per-page SEO: title, description, canonical, robots, Open Graph, Twitter
 * card and JSON-LD structured data (pass one object or an array).
 */
export default function Seo({
  title,
  description,
  path = '/',
  image,
  type = 'website',
  noindex = false,
  schema,
}) {
  const schemaJson = schema ? JSON.stringify(schema) : ''

  useEffect(() => {
    const fullTitle = title
      ? title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`
      : `${SITE_NAME} - Watch Movies and Web Series Online`
    const desc = clip(
      description ||
        'Watch movies and web series online on MovieFlex. Browse by genre and language.'
    )
    const url = `${SITE_URL}${path === '/' ? '/' : path}`
    const img = image || DEFAULT_OG_IMAGE

    document.title = fullTitle
    setMeta('description', desc)
    setMeta('robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1')
    setCanonical(url)

    setMeta('og:title', fullTitle, 'property')
    setMeta('og:description', desc, 'property')
    setMeta('og:type', type, 'property')
    setMeta('og:url', url, 'property')
    setMeta('og:site_name', SITE_NAME, 'property')
    setMeta('og:image', img, 'property')
    setMeta('og:locale', 'en_IN', 'property')

    setMeta('twitter:card', 'summary_large_image')
    setMeta('twitter:title', fullTitle)
    setMeta('twitter:description', desc)
    setMeta('twitter:image', img)
  }, [title, description, path, image, type, noindex])

  useEffect(() => {
    if (!schemaJson) return undefined
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.dataset.seo = 'page'
    script.textContent = schemaJson
    document.head.appendChild(script)
    return () => script.remove()
  }, [schemaJson])

  return null
}
