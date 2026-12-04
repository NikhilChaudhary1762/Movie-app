import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Film, Trash2 } from 'lucide-react'

import Navbar from '../components/Navbar'
import Seo from '../components/Seo'
import { useDownloadStore } from '../hooks/useDownloads'
import { makeKey, removeDownload, formatBytes } from '../services/offlineDownloads'
import { fileSrc } from '../utils/native'

// Plays a downloaded movie / episode from the phone's storage (no internet needed).
export default function OfflinePlayer() {
  const { kind, id } = useParams()
  const navigate = useNavigate()
  const videoRef = useRef(null)
  const lastSaved = useRef(0)
  const { items, ready } = useDownloadStore()
  const [mediaError, setMediaError] = useState('')

  const key = makeKey(kind, id)
  const item = items[key]
  const progressKey = `offline-progress-${key}`

  // Neighbouring downloaded episodes of the same series.
  const { previous, next } = useMemo(() => {
    if (!item || item.kind !== 'episode') return { previous: null, next: null }
    const list = Object.values(items)
      .filter((i) => i.kind === 'episode' && i.status === 'done' && (i.seriesId || '') === (item.seriesId || ''))
      .sort((a, b) => (a.season || 0) - (b.season || 0) || (a.episode || 0) - (b.episode || 0))
    const index = list.findIndex((i) => i.key === item.key)
    return {
      previous: index > 0 ? list[index - 1] : null,
      next: index >= 0 && index < list.length - 1 ? list[index + 1] : null,
    }
  }, [items, item])

  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (!video) return
    setMediaError('')
    const saved = Number(localStorage.getItem(progressKey) || 0)
    if (saved > 5 && saved < video.duration - 5) video.currentTime = saved
    video.play().catch(() => {})
  }

  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (!video || !video.duration) return
    const now = Math.floor(video.currentTime)
    if (now !== lastSaved.current && now % 3 === 0) {
      lastSaved.current = now
      localStorage.setItem(progressKey, String(video.currentTime))
    }
  }

  const handleEnded = () => {
    localStorage.removeItem(progressKey)
    if (next) navigate(`/offline/${next.kind}/${next.id}`, { replace: true })
  }

  const deleteAndLeave = async () => {
    if (!window.confirm('Delete this download from your phone?')) return
    await removeDownload(key)
    navigate('/downloads', { replace: true })
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <Navbar />
        <p className="p-8 text-center text-zinc-500">Loading…</p>
      </div>
    )
  }

  if (!item || item.status !== 'done') {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <Navbar />
        <div className="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">
          <Film size={56} className="text-zinc-700" />
          <h1 className="mt-5 text-2xl font-bold">Download not found</h1>
          <p className="mt-2 text-sm text-zinc-400">It may have been deleted, or it is still downloading.</p>
          <Link to="/downloads" className="mt-6 rounded-xl bg-red-600 px-6 py-3 font-semibold hover:bg-red-700">
            Go to Downloads
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <Seo title={`${item.title} (offline)`} path={`/offline/${kind}/${id}`} noindex />
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
        <Link to="/downloads" className="mb-4 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
          <ArrowLeft size={18} /> Downloads
        </Link>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/50">
          <video
            key={key}
            ref={videoRef}
            src={fileSrc(item.uri)}
            controls
            autoPlay
            playsInline
            className="mx-auto block max-h-[78vh] w-full bg-black object-contain"
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            onError={() => setMediaError('This file could not be played. Delete it and download it again.')}
          />
          {mediaError && (
            <div role="alert" className="border-t border-red-500/20 bg-red-950/40 px-4 py-3 text-sm text-red-300">
              {mediaError}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">{item.title}</h1>
            {item.subtitle && <p className="mt-1 text-sm text-zinc-400">{item.subtitle}</p>}
            <p className="mt-1 text-xs text-emerald-400">Offline · {formatBytes(item.size)}</p>
          </div>
          <button type="button" onClick={deleteAndLeave}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-300 hover:bg-red-600/20 hover:text-red-300">
            <Trash2 size={16} /> Delete
          </button>
        </div>

        {(previous || next) && (
          <div className="mt-6 flex flex-wrap gap-3">
            {previous && (
              <Link to={`/offline/${previous.kind}/${previous.id}`} replace
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/4 px-5 py-3 text-sm font-semibold hover:bg-white/10">
                <ChevronLeft size={18} /> Previous
              </Link>
            )}
            {next && (
              <Link to={`/offline/${next.kind}/${next.id}`} replace
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold hover:bg-red-700">
                Next Episode <ChevronRight size={18} />
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
