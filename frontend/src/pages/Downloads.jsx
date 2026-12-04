import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Download, Film, HardDrive, Play, RotateCcw, Trash2, X, Clock, Smartphone } from 'lucide-react'

import Navbar from '../components/Navbar'
import Seo from '../components/Seo'
import { useDownloadStore } from '../hooks/useDownloads'
import { removeDownload, removeAllDownloads, retryDownload, formatBytes } from '../services/offlineDownloads'
import { isNative } from '../utils/native'

const byEpisode = (a, b) =>
  (a.season || 0) - (b.season || 0) || (a.episode || 0) - (b.episode || 0) || a.createdAt - b.createdAt

function Thumb({ src, title }) {
  return (
    <div className="flex h-20 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-800">
      {src ? (
        <img src={src} alt={title} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <Film size={22} className="text-zinc-600" />
      )}
    </div>
  )
}

function Row({ item }) {
  const navigate = useNavigate()
  const done = item.status === 'done'
  const percent = Math.max(0, Math.min(100, item.progress || 0))

  const confirmDelete = () => {
    const message = done ? 'Delete this download from your phone?' : 'Remove this download?'
    if (window.confirm(message)) removeDownload(item.key)
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/3 p-3">
      <Thumb src={item.poster} title={item.title} />

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-bold text-white">{item.title}</h3>
        {item.subtitle && <p className="truncate text-xs text-zinc-400">{item.subtitle}</p>}

        {done && <p className="mt-1 text-xs text-emerald-400">{formatBytes(item.size)} · Ready offline</p>}

        {item.status === 'queued' && (
          <p className="mt-1 flex items-center gap-1 text-xs text-zinc-400">
            <Clock size={12} /> Waiting in queue…
          </p>
        )}

        {item.status === 'downloading' && (
          <div className="mt-2">
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
              <div className="h-full rounded-full bg-linear-to-r from-red-600 to-red-400 transition-all duration-300"
                style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              {percent}% · {formatBytes(item.bytes)}{item.total ? ` / ${formatBytes(item.total)}` : ''}
            </p>
          </div>
        )}

        {item.status === 'error' && <p className="mt-1 text-xs text-red-400">{item.error}</p>}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {done && (
          <button type="button" onClick={() => navigate(`/offline/${item.kind}/${item.id}`)}
            aria-label={`Play ${item.title}`}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-white active:scale-95">
            <Play size={20} fill="currentColor" />
          </button>
        )}
        {item.status === 'error' && (
          <button type="button" onClick={() => retryDownload(item.key)} aria-label="Retry"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-red-500/40 text-red-300">
            <RotateCcw size={18} />
          </button>
        )}
        <button type="button" onClick={confirmDelete} aria-label={done ? 'Delete download' : 'Cancel download'}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white">
          {done ? <Trash2 size={18} /> : <X size={18} />}
        </button>
      </div>
    </div>
  )
}

export default function Downloads() {
  const { items, ready } = useDownloadStore()

  const { active, movies, series, totalSize, doneCount } = useMemo(() => {
    const all = Object.values(items)
    const doneItems = all.filter((item) => item.status === 'done')
    const groups = new Map()
    for (const item of doneItems.filter((i) => i.kind === 'episode')) {
      const id = item.seriesId || item.seriesTitle || 'unknown'
      if (!groups.has(id)) groups.set(id, { id, title: item.seriesTitle || 'Web Series', poster: item.poster, episodes: [] })
      groups.get(id).episodes.push(item)
    }
    return {
      active: all.filter((item) => item.status !== 'done').sort((a, b) => a.createdAt - b.createdAt),
      movies: doneItems.filter((item) => item.kind === 'movie').sort((a, b) => b.finishedAt - a.finishedAt),
      series: [...groups.values()].map((g) => ({ ...g, episodes: g.episodes.sort(byEpisode) })),
      totalSize: doneItems.reduce((sum, item) => sum + (item.size || 0), 0),
      doneCount: doneItems.length,
    }
  }, [items])

  const clearAll = () => {
    if (window.confirm('Delete ALL downloaded videos from this phone?')) removeAllDownloads()
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <Seo title="Downloads" path="/downloads" noindex />
      <Navbar />

      <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-black">
              <Download className="text-red-500" /> Downloads
            </h1>
            {isNative && ready && (
              <p className="mt-1 flex items-center gap-2 text-sm text-zinc-400">
                <HardDrive size={15} />
                {doneCount} video{doneCount === 1 ? '' : 's'} · {formatBytes(totalSize)} used on this phone
              </p>
            )}
          </div>
          {isNative && doneCount > 0 && (
            <button type="button" onClick={clearAll}
              className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-red-600/20 hover:text-red-300">
              Delete all
            </button>
          )}
        </div>

        {!isNative && (
          <div className="rounded-2xl border border-white/10 bg-white/3 p-8 text-center">
            <Smartphone size={42} className="mx-auto text-zinc-600" />
            <h2 className="mt-4 text-xl font-bold">Offline downloads work in the Android app</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              On the website the Download button saves the video to your browser's normal Downloads folder.
            </p>
            <Link to="/" className="mt-5 inline-block rounded-xl bg-red-600 px-5 py-3 font-semibold hover:bg-red-700">
              Back to Home
            </Link>
          </div>
        )}

        {isNative && !ready && <p className="animate-pulse text-zinc-500">Loading your downloads…</p>}

        {isNative && ready && doneCount === 0 && active.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/3 p-10 text-center">
            <Download size={42} className="mx-auto text-zinc-700" />
            <h2 className="mt-4 text-xl font-bold">No downloads yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-zinc-400">
              Open any movie or episode and tap Download. It will be saved here and play without internet.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link to="/movies" className="rounded-xl bg-red-600 px-5 py-3 font-semibold hover:bg-red-700">Movies</Link>
              <Link to="/series" className="rounded-xl border border-white/15 px-5 py-3 font-semibold hover:bg-white/10">Web Series</Link>
            </div>
          </div>
        )}

        {isNative && ready && active.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-red-500">In progress</h2>
            <div className="space-y-3">{active.map((item) => <Row key={item.key} item={item} />)}</div>
          </section>
        )}

        {isNative && ready && movies.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-red-500">Movies</h2>
            <div className="space-y-3">{movies.map((item) => <Row key={item.key} item={item} />)}</div>
          </section>
        )}

        {isNative && ready && series.map((group) => (
          <section key={group.id} className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-red-500">
              {group.title}
              <span className="ml-2 text-xs font-medium normal-case tracking-normal text-zinc-500">
                {group.episodes.length} episode{group.episodes.length === 1 ? '' : 's'}
              </span>
            </h2>
            <div className="space-y-3">{group.episodes.map((item) => <Row key={item.key} item={item} />)}</div>
          </section>
        ))}
      </main>
    </div>
  )
}
