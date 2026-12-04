import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Download, CheckCircle2, Clock, X, RotateCcw, Play, Trash2 } from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import { useDownloadItem } from '../hooks/useDownloads'
import {
  startDownload,
  removeDownload,
  retryDownload,
  formatBytes,
} from '../services/offlineDownloads'

/**
 * Download button for a movie or an episode.
 *
 * variant="button" : full width block (movie page, episode page)
 * variant="icon"   : small round button (episode cards)
 */
export default function DownloadButton({
  kind, // 'movie' | 'episode'
  id,
  title,
  subtitle = '',
  poster = '',
  seriesId = '',
  seriesTitle = '',
  season = null,
  episode = null,
  variant = 'button',
}) {
  const item = useDownloadItem(kind, id)
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const status = item?.status
  const percent = Math.max(0, Math.min(100, item?.progress || 0))

  const stop = (event) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()
  }

  const begin = async (event) => {
    stop(event)
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } })
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const result = await startDownload({
        kind, id, title, subtitle, poster, seriesId, seriesTitle, season, episode,
      })
      if (result === 'browser') setMessage('Download started. Check your browser downloads.')
    } catch (error) {
      const code = error?.response?.data?.code
      setMessage(
        code === 'LOGIN_REQUIRED'
          ? 'Please log in again to download.'
          : error?.response?.data?.message || error?.message || 'Could not start the download.'
      )
    } finally {
      setBusy(false)
    }
  }

  const cancel = (event) => {
    stop(event)
    removeDownload(item.key)
  }

  const remove = (event) => {
    stop(event)
    if (window.confirm('Delete this download from your phone?')) removeDownload(item.key)
  }

  const retry = (event) => {
    stop(event)
    retryDownload(item.key)
  }

  const playOffline = (event) => {
    stop(event)
    navigate(`/offline/${kind}/${id}`)
  }

  // ------------------------------------------------------------------ icon
  if (variant === 'icon') {
    const base =
      'relative flex h-11 w-11 items-center justify-center rounded-full border text-white transition active:scale-95'

    if (status === 'downloading') {
      return (
        <button
          type="button"
          onClick={cancel}
          title="Downloading. Tap to cancel"
          aria-label={`Downloading ${percent}%. Tap to cancel`}
          className={`${base} border-red-500/40 bg-black/70`}
        >
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="19" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" />
            <circle
              cx="22" cy="22" r="19" fill="none" stroke="#ef4444" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={`${(percent / 100) * 119.4} 119.4`}
            />
          </svg>
          <span className="text-[10px] font-bold">{percent}</span>
        </button>
      )
    }
    if (status === 'queued') {
      return (
        <button type="button" onClick={cancel} title="Queued. Tap to cancel" aria-label="Queued. Tap to cancel"
          className={`${base} border-white/20 bg-black/70`}>
          <Clock size={18} />
        </button>
      )
    }
    if (status === 'done') {
      return (
        <button type="button" onClick={playOffline} title="Downloaded. Tap to play offline" aria-label="Downloaded. Tap to play offline"
          className={`${base} border-emerald-500/50 bg-emerald-600/80`}>
          <CheckCircle2 size={20} />
        </button>
      )
    }
    if (status === 'error') {
      return (
        <button type="button" onClick={retry} title={item.error || 'Failed. Tap to retry'} aria-label="Download failed. Tap to retry"
          className={`${base} border-red-500/50 bg-red-700/80`}>
          <RotateCcw size={18} />
        </button>
      )
    }
    return (
      <button type="button" onClick={begin} disabled={busy} title="Download" aria-label="Download"
        className={`${base} border-white/20 bg-black/70 hover:bg-red-600 disabled:opacity-60`}>
        <Download size={19} />
      </button>
    )
  }

  // ---------------------------------------------------------------- button
  const pill =
    'inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-semibold transition disabled:opacity-60'

  return (
    <div className="flex flex-col items-start gap-2">
      {status === 'downloading' && (
        <div className="w-full min-w-64 max-w-sm rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold text-white">Downloading… {percent}%</span>
            <button type="button" onClick={cancel} aria-label="Cancel download"
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
              <X size={18} />
            </button>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full rounded-full bg-linear-to-r from-red-600 to-red-400 transition-all duration-300"
              style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            {formatBytes(item.bytes)} {item.total ? `/ ${formatBytes(item.total)}` : ''}
          </p>
        </div>
      )}

      {status === 'queued' && (
        <button type="button" onClick={cancel}
          className={`${pill} border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10`}>
          <Clock size={18} /> Queued · tap to cancel
        </button>
      )}

      {status === 'done' && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={playOffline}
            className={`${pill} border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25`}>
            <CheckCircle2 size={18} /> Downloaded
            <span className="inline-flex items-center gap-1 text-emerald-200/80">
              · <Play size={14} fill="currentColor" /> Play offline
            </span>
          </button>
          <button type="button" onClick={remove} aria-label="Delete download" title="Delete download"
            className="rounded-xl border border-white/10 bg-white/5 p-3.5 text-zinc-300 hover:bg-red-600/20 hover:text-red-300">
            <Trash2 size={18} />
          </button>
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-start gap-2">
          <button type="button" onClick={retry}
            className={`${pill} border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20`}>
            <RotateCcw size={18} /> Retry download
          </button>
          <p className="max-w-sm text-xs text-red-300/90">{item.error}</p>
          <button type="button" onClick={cancel} className="text-xs text-zinc-500 underline hover:text-zinc-300">
            Remove
          </button>
        </div>
      )}

      {!status && (
        <button type="button" onClick={begin} disabled={busy}
          className={`${pill} border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400 hover:bg-emerald-500/20`}>
          <Download size={18} />
          {busy ? 'Please wait…' : isAuthenticated ? 'Download' : 'Login to Download'}
        </button>
      )}

      {message && <p className="max-w-sm text-xs text-amber-300">{message}</p>}
    </div>
  )
}
