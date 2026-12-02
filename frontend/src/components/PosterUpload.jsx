import { useRef, useState } from 'react'
import api from '../services/api'

const MAX_MB = 10
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']

/**
 * Poster field: upload an image file (stored on Cloudinary through
 * POST /api/upload) or paste a poster URL. Calls onChange(url).
 */
export default function PosterUpload({ value, onChange, folder = 'movies', label = 'Poster' }) {
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')

  const handleFile = async (file) => {
    if (!file) return
    setError('')

    if (!TYPES.includes(file.type)) {
      setError('Only JPG, PNG, WEBP, GIF or AVIF images are allowed.')
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`Image must be smaller than ${MAX_MB} MB.`)
      return
    }

    try {
      setUploading(true)
      setProgress(0)
      const body = new FormData()
      body.append('file', file)

      const { data } = await api.post(`/upload?folder=${folder}`, body, {
        onUploadProgress: (e) => {
          if (e.total) setProgress(Math.round((e.loaded / e.total) * 100))
        },
      })

      const url = data.url || data.fileUrl
      if (!url) throw new Error('Upload finished but no image URL was returned.')
      onChange(url)
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Poster upload failed.')
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div
      className="poster-upload"
      style={{ display: 'flex', flexDirection: 'column', gap: 8, gridColumn: '1 / -1' }}
    >
      <label style={{ fontWeight: 600 }}>{label} *</label>

      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div
          style={{
            width: 110, aspectRatio: '2 / 3', borderRadius: 10, overflow: 'hidden',
            background: '#18181b', border: '1px solid #3f3f46', flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 12, color: '#a1a1aa', textAlign: 'center',
          }}
        >
          {value ? (
            <img src={value} alt="Poster preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            'No poster'
          )}
        </div>

        <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={(e) => handleFile(e.target.files?.[0])}
            disabled={uploading}
          />

          {uploading && (
            <div>
              <div style={{ height: 8, background: '#333', borderRadius: 8, overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', background: '#e50914', transition: 'width .2s' }} />
              </div>
              <small>Uploading poster… {progress}%</small>
            </div>
          )}

          <input
            type="url"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="…or paste a poster image URL"
            required
          />

          {value && !uploading && (
            <button type="button" onClick={() => onChange('')} style={{ alignSelf: 'flex-start' }}>
              Remove poster
            </button>
          )}

          {error && <small style={{ color: '#f87171' }} role="alert">{error}</small>}
        </div>
      </div>
    </div>
  )
}
