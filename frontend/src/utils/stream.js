import api from '../services/api'

const apiBase = () => (api.defaults.baseURL || '').replace(/\/$/, '')

// How many plain attempts before falling back to the API proxy.
// 1st-2nd try: short redirect to a signed Backblaze URL (fast, free for Render).
// 3rd try onward: the API streams the bytes itself (works even when the phone
// cannot reach Backblaze directly or the redirect is blocked).
export const PROXY_AFTER = 2
export const MAX_RETRIES = 6

export function streamUrl(kind, id, attempt = 0) {
  const params = new URLSearchParams()
  const token = localStorage.getItem('token')
  if (token) params.set('token', token)
  if (attempt >= PROXY_AFTER) params.set('mode', 'proxy')
  const qs = params.toString()
  return `${apiBase()}/${kind}s/${id}/stream${qs ? `?${qs}` : ''}`
}

export const retryDelay = (attempt) => Math.min(2000 * attempt, 8000)

// A <video> element cannot read the body of a failed request, so after the
// last retry we ask the API what is wrong and show that instead of a guess.
export async function explainStreamFailure(kind, id) {
  try {
    const { data } = await api.get(`/${kind}s/${id}/stream-check`, { timeout: 25000 })
    if (data && data.ok === false && data.message) return data.message
    return ''
  } catch (error) {
    if (!error.response) {
      return 'Server se connect nahi ho pa raha. Internet check karein ya thodi der baad dobara try karein (free server ko jagne mein 30-60 second lag sakte hain).'
    }
    return ''
  }
}

// Fire-and-forget request that wakes a sleeping Render instance.
export function warmUpServer() {
  try {
    fetch(`${apiBase()}/health`, { method: 'GET', cache: 'no-store' }).catch(() => {})
  } catch {
    /* ignore */
  }
}
