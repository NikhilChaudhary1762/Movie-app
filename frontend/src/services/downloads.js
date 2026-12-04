import api from './api'
import { isNative } from '../utils/native'

// Asks the API for a fresh signed link to the original file. If the server is
// still running an older backend without /download-link (404), fall back to
// the older /download endpoint, which redirects to the signed file.
async function getDownloadInfo(kind, id) {
  try {
    const { data } = await api.get(`/${kind}s/${id}/download-link`, { timeout: 60000 })
    if (!data?.url) throw new Error('Server did not return a download link.')
    return data
  } catch (error) {
    const status = error?.response?.status
    const notFound = status === 404 && /route not found/i.test(error?.response?.data?.message || '')
    if (!notFound) throw error
    const base = (api.defaults.baseURL || '').replace(/\/$/, '')
    const token = encodeURIComponent(localStorage.getItem('token') || '')
    return { url: `${base}/${kind}s/${id}/download?token=${token}`, filename: '' }
  }
}

/**
 * Starts a normal browser download of the original file.
 * Android app: the link opens in the phone's own browser (Chrome), which
 * downloads it with its own download manager. Nothing is stored inside the app.
 */
export async function openDownload(kind, id) {
  const data = await getDownloadInfo(kind, id)
  const link = document.createElement('a')
  link.href = data.url
  if (isNative) link.target = '_blank'
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}
