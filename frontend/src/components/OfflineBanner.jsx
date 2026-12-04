import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { WifiOff } from 'lucide-react'
import { isNative } from '../utils/native'

// Android app only: when the phone has no internet, point to the Downloads page.
export default function OfflineBanner() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const { pathname } = useLocation()

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  if (!isNative || online || pathname.startsWith('/downloads') || pathname.startsWith('/offline')) return null

  return (
    <div className="fixed inset-x-0 bottom-0 z-60 flex items-center justify-center gap-3 border-t border-amber-500/30 bg-zinc-950/95 px-4 py-3 text-sm text-amber-200 backdrop-blur">
      <WifiOff size={18} />
      <span>You are offline.</span>
      <Link to="/downloads" className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white">
        Open Downloads
      </Link>
    </div>
  )
}
