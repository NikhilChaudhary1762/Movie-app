# Changes

## Home / Movies / Web Series
- Home: tabs **All / Movies / Web Series** (`/?type=movies`, `/?type=series`). "All" shows both, with a Movie / Web Series badge on every card.
- `/movies` shows only movies (genre filter fixed: it read `genre`, the data uses `genres`; Navbar added).
- `/series` shows only web series.

## Poster upload
- New `PosterUpload` component in both admin movie forms (`Admin.jsx`, `AdminDashboard.jsx`): choose an image (JPG/PNG/WEBP/GIF/AVIF, max 10 MB), live preview, progress bar. URL paste still works.
- Uses existing `POST /api/upload` (Cloudinary); now takes `?folder=movies|series|episodes`.

## Links expiring
Cause: editing a movie loaded a temporary signed B2 URL into the form and saved it back over the permanent `b2://` key; episode download links were signed once at page load (1 hour).
- Server converts any signed B2 URL back to `b2://key` on save and when streaming (`backend/utils/mediaRef.js`), so already-broken records recover automatically.
- Playback always goes through `/api/movies/:id/stream` and `/api/episodes/:id/stream`.
- Downloads: new `/api/movies/:id/download` and `/api/episodes/:id/download` create a fresh link at the moment of the click.
- Players reconnect and resume from the same second if the connection drops (up to 5 tries).
- Non-admin users no longer receive raw storage keys from `/access`.

## SEO
- `Seo` component: title, description, canonical, robots, Open Graph, Twitter card per page.
- JSON-LD: WebSite + SearchAction, ItemList, Movie, TVSeries, BreadcrumbList.
- Dynamic sitemap: `GET /sitemap.xml` and `/api/seo/sitemap.xml` on the API (all titles + images); `npm run build` also regenerates `public/sitemap.xml` (`scripts/generate-sitemap.mjs`).
- Better index.html (OG defaults, preconnect, noscript content), robots.txt, og-image.svg, lazy images with descriptive alt text, one h1 per page, immutable cache headers for /assets on Vercel.
- Set `VITE_SITE_URL` if the public domain changes (default https://movieflex98.onrender.com).

## Deploy
1. Backend: deploy `backend/` (Cloudinary + B2 env vars already used).
2. Frontend: `npm install && npm run build`.
3. Search Console: submit `https://movieflex98.onrender.com/sitemap.xml`.
