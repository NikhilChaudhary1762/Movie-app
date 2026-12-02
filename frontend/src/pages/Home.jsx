import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../services/api'
import Navbar from '../components/Navbar'
import MovieCard from '../components/MovieCard'
import Seo from '../components/Seo'
import { SITE_NAME, SITE_URL } from '../config'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'movies', label: 'Movies' },
  { key: 'series', label: 'Web Series' },
]

export default function Home() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.some((t) => t.key === searchParams.get('type'))
    ? searchParams.get('type')
    : 'all'

  const [movies, setMovies] = useState([])
  const [series, setSeries] = useState([])
  const [search, setSearch] = useState('')
  const [genre, setGenre] = useState('All')
  const [language, setLanguage] = useState('All')
  const [sort, setSort] = useState('default')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Movies and web series load independently, so one failing never hides the other.
  useEffect(() => {
    let cancelled = false

    const load = async () => {
      const [m, s] = await Promise.allSettled([
        api.get('/movies'),
        api.get('/series'),
      ])
      if (cancelled) return

      if (m.status === 'fulfilled') setMovies(m.value.data.movies || [])
      if (s.status === 'fulfilled') setSeries(s.value.data.series || [])
      if (m.status === 'rejected' && s.status === 'rejected') {
        setError('Unable to load movies and web series')
      }
      setLoading(false)
    }

    load()
    return () => { cancelled = true }
  }, [])

  const changeTab = (key) => {
    setGenre('All')
    setLanguage('All')
    setSearchParams(key === 'all' ? {} : { type: key })
  }

  // One list for the grid; each entry remembers what it is.
  const items = useMemo(() => {
    const list = []
    if (tab !== 'series') movies.forEach((m) => list.push({ ...m, kind: 'movie' }))
    if (tab !== 'movies') series.forEach((s) => list.push({ ...s, kind: 'series' }))
    return list
  }, [tab, movies, series])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()

    return items
      .filter((item) => {
        const matchesSearch = !q || item.title?.toLowerCase().includes(q)
        const matchesGenre = genre === 'All' || item.genres?.includes(genre)
        const matchesLanguage =
          language === 'All' || item.language === language
        return matchesSearch && matchesGenre && matchesLanguage
      })
      .sort((a, b) => {
        if (sort === 'rating') return (b.rating || 0) - (a.rating || 0)
        if (sort === 'title') return a.title.localeCompare(b.title)
        if (sort === 'year') {
          return (
            new Date(b.releaseDate || b.createdAt || 0) -
            new Date(a.releaseDate || a.createdAt || 0)
          )
        }
        return 0
      })
  }, [items, search, genre, language, sort])

  const featured =
    movies.find((m) => m.featured) || movies[0] || series[0]
  const featuredIsSeries = !movies.length || !(movies.find((m) => m.featured) || movies[0])
  const featuredPath = featured
    ? `${featuredIsSeries ? '/series' : '/movies'}/${featured._id}`
    : '/'

  const genres = ['All', ...new Set(items.flatMap((i) => i.genres || []))]
  const languages = [
    'All',
    ...new Set(items.map((i) => i.language).filter(Boolean)),
  ]

  const heading =
    tab === 'movies' ? 'All Movies' : tab === 'series' ? 'All Web Series' : 'Movies & Web Series'

  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Latest movies and web series on MovieFlex',
      itemListElement: [
        ...movies.slice(0, 10).map((m) => ({ kind: 'movies', item: m })),
        ...series.slice(0, 10).map((s) => ({ kind: 'series', item: s })),
      ].map(({ kind, item }, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_URL}/${kind}/${item._id}`,
        name: item.title,
      })),
    },
  ]

  const selectClass =
    'rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-white transition-all duration-300 hover:border-red-500 focus:border-red-500 focus:outline-none'

  return (
    <div className="min-h-screen bg-linear-to-b from-zinc-950 via-black to-zinc-950 text-white">
      <Seo
        title="MovieFlex - Watch Movies and Web Series Online"
        description="Watch the latest movies and web series online on MovieFlex. Browse by genre, language, rating and release year."
        path="/"
        image={featured?.poster}
        schema={schema}
      />

      <Navbar />

      {/* HERO BANNER */}
      {!loading && featured && (
        <section
          aria-label="Featured title"
          className="relative flex min-h-120 items-center overflow-hidden bg-zinc-900 md:min-h-150"
          style={{
            backgroundImage: featured.poster ? `url("${featured.poster}")` : 'none',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div className="absolute inset-0 bg-linear-to-r from-black via-black/80 to-transparent" />
          <div className="absolute inset-0 bg-linear-to-t from-zinc-950 via-transparent to-black/30" />

          <div className="relative z-10 max-w-2xl px-6 py-16 md:px-16">
            <span className="mb-4 inline-block rounded bg-red-600 px-3 py-1 text-sm font-bold uppercase tracking-wider">
              {featuredIsSeries ? 'Featured Web Series' : 'MovieFlex Original'}
            </span>

            <h2 className="mb-5 text-4xl font-extrabold leading-tight md:text-6xl">
              {featured.title}
            </h2>

            {!featuredIsSeries && (
              <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-zinc-300">
                <span className="font-semibold text-green-400">
                  ⭐ {featured.rating || 'N/A'}
                </span>
                <span>
                  {featured.releaseDate
                    ? new Date(featured.releaseDate).getFullYear()
                    : ''}
                </span>
                <span>{featured.language}</span>
                <span>{featured.duration ? `${featured.duration} min` : ''}</span>
              </div>
            )}

            <p className="mb-8 line-clamp-4 max-w-xl text-sm leading-7 text-zinc-300 md:text-base">
              {featured.description || 'Discover your next favorite title on MovieFlex.'}
            </p>

            <div className="flex flex-wrap gap-4">
              <Link
                to={featuredPath}
                className="rounded-lg bg-red-600 px-6 py-3 font-bold text-white shadow-lg transition-all duration-300 hover:scale-105 hover:bg-red-700 hover:shadow-red-500/30"
              >
                ▶ Watch Now
              </Link>
              <Link
                to={featuredPath}
                className="rounded-lg bg-zinc-700/80 px-6 py-3 font-bold text-white transition hover:bg-zinc-600"
              >
                ℹ More Info
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-7xl px-6 py-10">
        <h1 className="bg-linear-to-r from-white via-zinc-200 to-zinc-500 bg-clip-text text-3xl font-extrabold text-transparent md:text-5xl">
          Watch Movies and Web Series Online
        </h1>

        <p className="mt-3 text-zinc-400">
          Explore movies and web series by genre, language and rating on MovieFlex.
        </p>

        {/* Type tabs */}
        <div
          role="tablist"
          aria-label="Content type"
          className="mt-8 inline-flex rounded-xl border border-zinc-800 bg-zinc-900/80 p-1"
        >
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => changeTab(t.key)}
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition ${
                tab === t.key
                  ? 'bg-red-600 text-white shadow-lg shadow-red-600/20'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
              <span className="ml-2 text-xs opacity-70">
                {t.key === 'all'
                  ? movies.length + series.length
                  : t.key === 'movies'
                    ? movies.length
                    : series.length}
              </span>
            </button>
          ))}
        </div>

        {/* Search */}
        <input
          type="search"
          aria-label="Search movies and web series"
          placeholder="Search movies and web series..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mt-6 block w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 text-white placeholder:text-zinc-500 shadow-lg transition-all duration-300 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 focus:outline-none"
        />

        {/* Filters */}
        <div className="mt-5 flex flex-wrap gap-4">
          <select aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)} className={selectClass}>
            {genres.map((g) => (
              <option key={g} value={g}>{g === 'All' ? 'All Genres' : g}</option>
            ))}
          </select>

          <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} className={selectClass}>
            {languages.map((lang) => (
              <option key={lang} value={lang}>{lang === 'All' ? 'All Languages' : lang}</option>
            ))}
          </select>

          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)} className={selectClass}>
            <option value="default">Default Order</option>
            <option value="rating">Highest Rating</option>
            <option value="title">Title A-Z</option>
            <option value="year">Newest First</option>
          </select>

          <button
            onClick={() => {
              setSearch('')
              setGenre('All')
              setLanguage('All')
              setSort('default')
            }}
            className="rounded-xl bg-red-600 px-5 py-3 font-semibold text-white transition-all duration-300 hover:scale-105 hover:bg-red-700 hover:shadow-lg hover:shadow-red-500/20"
          >
            Reset Filters
          </button>
        </div>

        <h2 className="mb-6 mt-10 flex items-center gap-3 text-2xl font-bold text-white md:text-3xl">
          <span className="h-8 w-1.5 rounded-full bg-red-600"></span>
          {heading}
          <span className="rounded-lg bg-zinc-800 px-3 py-1 text-sm text-zinc-400">
            {filtered.length}
          </span>
        </h2>

        {loading && <p className="text-zinc-400">Loading...</p>}
        {error && <p className="text-red-500">{error}</p>}
        {!loading && !error && filtered.length === 0 && (
          <p className="text-zinc-400">Nothing found.</p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((item) => (
            <MovieCard key={`${item.kind}-${item._id}`} movie={item} kind={item.kind} />
          ))}
        </div>
      </main>
    </div>
  )
}
