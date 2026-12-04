import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Download } from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import { openDownload } from '../services/downloads'

/**
 * Download button for a movie or an episode. It opens the original file link
 * so the browser downloads it (login required).
 *
 * variant="button" : normal button (movie page, episode page)
 * variant="icon"   : small round button (episode cards)
 */
export default function DownloadButton({ kind, id, variant = 'button' }) {
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const begin = async (event) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } })
      return
    }
    setBusy(true)
    setMessage('')
    try {
      await openDownload(kind, id)
    } catch (error) {
      const data = error?.response?.data
      setMessage(
        data?.code === 'LOGIN_REQUIRED'
          ? 'Please log in again to download.'
          : data?.message || (error?.response ? 'Server error while downloading.' : 'No internet connection.')
      )
    } finally {
      setBusy(false)
    }
  }

  if (variant === 'icon') {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={begin}
          disabled={busy}
          title="Download"
          aria-label="Download"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white transition hover:bg-red-600 active:scale-95 disabled:opacity-60"
        >
          <Download size={19} className={busy ? 'animate-pulse' : ''} />
        </button>
        {message && <p className="max-w-48 text-right text-[11px] text-amber-300">{message}</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={begin}
        disabled={busy}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-6 py-3.5 font-semibold text-emerald-300 transition hover:border-emerald-400 hover:bg-emerald-500/20 disabled:opacity-60"
      >
        <Download size={18} />
        {busy ? 'Please wait…' : isAuthenticated ? 'Download' : 'Login to Download'}
      </button>
      {message && <p className="max-w-sm text-xs text-amber-300">{message}</p>}
    </div>
  )
}
