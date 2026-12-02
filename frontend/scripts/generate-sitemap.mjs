// Runs before `vite build` (see "prebuild" in package.json).
// Fetches every movie and web series from the API and writes
// public/sitemap.xml, so new titles are in the sitemap after each deploy.
// If the API cannot be reached the existing sitemap.xml is left unchanged.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const API = (process.env.VITE_API_URL || 'https://movieflex99.onrender.com/api').replace(/\/+$/, '')
const SITE = (process.env.VITE_SITE_URL || 'https://movieflex98.onrender.com').replace(/\/+$/, '')
const out = fileURLToPath(new URL('../public/sitemap.xml', import.meta.url))

const esc = (v) => String(v).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]))

async function get(path) {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(60000) })
  if (!res.ok) throw new Error(`${path} -> ${res.status}`)
  return res.json()
}

try {
  const [m, s] = await Promise.all([get('/movies'), get('/series')])
  const entry = (path, lastmod, priority, freq) =>
    `  <url>\n    <loc>${esc(SITE + path)}</loc>${lastmod ? `\n    <lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}\n    <changefreq>${freq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`

  const urls = [
    entry('/', null, '1.0', 'daily'),
    entry('/movies', null, '0.9', 'daily'),
    entry('/series', null, '0.9', 'daily'),
    ...(m.movies || []).map((x) => entry(`/movies/${x._id}`, x.updatedAt, '0.8', 'weekly')),
    ...(s.series || []).map((x) => entry(`/series/${x._id}`, x.updatedAt, '0.8', 'weekly')),
  ]

  await writeFile(out, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`)
  console.log(`sitemap.xml written: ${urls.length} URLs`)
} catch (error) {
  console.warn(`sitemap skipped (${error.message}); keeping the existing public/sitemap.xml`)
}
