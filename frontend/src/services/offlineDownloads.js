// Offline download engine for the MovieFlex Android app.
//
//  * Android app : files are saved in the app's private storage (no storage
//                  permission needed) and can be played from the Downloads page
//                  without internet.
//  * Normal web  : the browser's own download manager is used.
//
// Downloads run one at a time (the rest wait in a queue) so a season download
// does not choke the phone's connection.

import { Filesystem, Directory } from '@capacitor/filesystem'
import { FileTransfer } from '@capacitor/file-transfer'
import api from './api'
import { isNative } from '../utils/native'

const DIR = 'movieflex/downloads'
const MANIFEST = 'movieflex/downloads.json'

// ---------------------------------------------------------------------------
// Tiny store (works with React's useSyncExternalStore)
// ---------------------------------------------------------------------------

let items = {} // key -> item
let ready = false
let snapshot = { items, ready }
const listeners = new Set()

const emit = () => {
  snapshot = { items: { ...items }, ready }
  listeners.forEach((listener) => listener())
}

export const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getSnapshot = () => snapshot

export const makeKey = (kind, id) => `${kind}:${id}`

const patch = (key, changes) => {
  if (!items[key]) return
  items = { ...items, [key]: { ...items[key], ...changes } }
  emit()
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

let persistTimer = null
const persist = () => {
  if (!isNative) return
  clearTimeout(persistTimer)
  persistTimer = setTimeout(async () => {
    try {
      await Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => {})
      await Filesystem.writeFile({
        path: MANIFEST,
        directory: Directory.Data,
        data: JSON.stringify(Object.values(items)),
        encoding: 'utf8',
        recursive: true,
      })
    } catch (error) {
      console.warn('Could not save downloads list:', error)
    }
  }, 300)
}

let initPromise = null
export function initDownloads() {
  if (initPromise) return initPromise
  initPromise = (async () => {
    if (!isNative) {
      ready = true
      emit()
      return
    }
    try {
      const file = await Filesystem.readFile({ path: MANIFEST, directory: Directory.Data, encoding: 'utf8' })
      const list = JSON.parse(typeof file.data === 'string' ? file.data : '[]')
      const next = {}
      for (const item of list) {
        if (!item?.key) continue
        if (item.status === 'done') {
          // Drop entries whose file was deleted (e.g. cleared from phone settings).
          try {
            const stat = await Filesystem.stat({ path: item.relPath, directory: Directory.Data })
            if (!stat.size) continue
            next[item.key] = { ...item, size: stat.size }
          } catch {
            continue
          }
        } else {
          // The app was closed while this one was running.
          next[item.key] = {
            ...item,
            status: 'error',
            error: 'Download was interrupted. Tap retry.',
            progress: 0,
            bytes: 0,
          }
        }
      }
      items = next
    } catch {
      items = {} // first launch: no manifest yet
    }
    ready = true
    emit()
  })()
  return initPromise
}

// ---------------------------------------------------------------------------
// Queue + worker
// ---------------------------------------------------------------------------

const queue = []
let running = null // key currently downloading
let runningToken = null // identifies the pump() call that owns `running`
let runCounter = 0
// url -> key for every native transfer that is still in flight (a cancelled
// transfer keeps running natively until it ends, so there can briefly be two).
const activeTransfers = new Map()

const extOf = (name) => {
  const match = /\.(mp4|m4v|mkv|webm|mov|avi|3gp|ts)$/i.exec(name || '')
  return match ? match[0].toLowerCase() : '.mp4'
}

const safeId = (value) => String(value).replace(/[^a-zA-Z0-9_-]/g, '')

async function removeFile(relPath) {
  if (!relPath) return
  try {
    await Filesystem.deleteFile({ path: relPath, directory: Directory.Data })
  } catch {
    /* already gone */
  }
}

let lastUiUpdate = 0
let progressHandle = null
async function ensureProgressListener() {
  if (progressHandle || !isNative) return
  progressHandle = await FileTransfer.addListener('progress', (event) => {
    if (event.type !== 'download') return

    let key = activeTransfers.get(event.url)
    if (!key && activeTransfers.size === 1) key = [...activeTransfers.values()][0]
    if (!key || !items[key]) return

    const now = Date.now()
    if (now - lastUiUpdate < 250 && event.bytes < event.contentLength) return
    lastUiUpdate = now

    const current = items[key]
    const total = event.lengthComputable && event.contentLength > 0 ? event.contentLength : current.total || 0
    patch(key, {
      bytes: event.bytes,
      total,
      progress: total ? Math.min(99, Math.floor((event.bytes / total) * 100)) : 0,
    })
  })
}

const describeError = (error) => {
  const status = error?.response?.status
  const data = error?.response?.data
  if (status === 401) return 'Please log in again to download.'
  if (data?.message) return data.message
  const native = error?.data
  if (native?.httpStatus) return `Server error (${native.httpStatus}) while downloading.`
  const text = String(error?.message || error || '')
  if (/ENOSPC|space/i.test(text)) return 'Not enough storage on the phone.'
  if (/timeout|timed out/i.test(text)) return 'Connection timed out. Check your internet and retry.'
  if (!error?.response && /network|failed to fetch|unable to resolve|UnknownHost/i.test(text)) {
    return 'No internet connection.'
  }
  return text || 'Download failed.'
}

async function downloadOne(key) {
  if (!items[key]) return

  const run = ++runCounter
  // True once the user removed/cancelled this download (or replaced it).
  const cancelled = () => items[key]?.run !== run

  patch(key, { status: 'downloading', progress: 0, bytes: 0, error: null, run })

  const item = items[key]
  let relPath = ''
  let transferUrl = ''
  try {
    // Fresh signed link (valid for 2 hours) straight to Backblaze.
    const { data } = await api.get(`/${item.kind}s/${item.id}/download-link`, { timeout: 60000 })
    if (!data?.url) throw new Error('Server did not return a download link.')
    if (cancelled()) return

    relPath = `${DIR}/${item.kind}-${safeId(item.id)}-${run}${extOf(data.filename)}`
    await Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => {})
    await removeFile(relPath) // never resume into a stale partial file
    const { uri } = await Filesystem.getUri({ path: relPath, directory: Directory.Data })

    patch(key, { total: Number(data.size) || 0, relPath, uri })
    await ensureProgressListener()

    transferUrl = data.url
    activeTransfers.set(transferUrl, key)
    await FileTransfer.downloadFile({
      url: data.url,
      path: uri,
      progress: true,
      connectTimeout: 60000,
      readTimeout: 120000,
    })

    // Cancelled while the native transfer was still running: throw the file away.
    if (cancelled()) {
      await removeFile(relPath)
      return
    }

    // Verify the file really is complete before calling it "downloaded".
    const stat = await Filesystem.stat({ path: relPath, directory: Directory.Data })
    const expected = Number(data.size) || 0
    if (!stat.size || (expected && stat.size < expected * 0.98)) {
      throw new Error('Download finished but the file is incomplete. Please retry.')
    }

    patch(key, {
      status: 'done',
      progress: 100,
      bytes: stat.size,
      size: stat.size,
      total: stat.size,
      error: null,
      finishedAt: Date.now(),
    })
    persist()
  } catch (error) {
    await removeFile(relPath)
    if (cancelled()) return
    patch(key, { status: 'error', error: describeError(error), progress: 0, bytes: 0 })
    persist()
  } finally {
    if (transferUrl) activeTransfers.delete(transferUrl)
  }
}

function pump() {
  if (running || !queue.length) return
  const key = queue.shift()
  if (!items[key] || items[key].status !== 'queued') return pump()

  const token = {}
  running = key
  runningToken = token
  downloadOne(key).finally(() => {
    if (runningToken === token) {
      running = null
      runningToken = null
    }
    pump()
  })
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Start (or queue) a download.
 * meta: { kind: 'movie'|'episode', id, title, subtitle?, poster?, seriesId?, season?, episode? }
 * Returns 'started' | 'exists' | 'browser'.
 */
export async function startDownload(meta) {
  const key = makeKey(meta.kind, meta.id)

  // ---- Normal website: hand the file to the browser's download manager ----
  if (!isNative) {
    const { data } = await api.get(`/${meta.kind}s/${meta.id}/download-link`, { timeout: 60000 })
    if (!data?.url) throw new Error('Server did not return a download link.')
    const link = document.createElement('a')
    link.href = data.url
    link.download = data.filename || ''
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    return 'browser'
  }

  // ---- Android app ----
  await initDownloads()
  const existing = items[key]
  if (existing && ['done', 'queued', 'downloading'].includes(existing.status)) return 'exists'

  items = {
    ...items,
    [key]: {
      key,
      kind: meta.kind,
      id: meta.id,
      title: meta.title || 'Untitled',
      subtitle: meta.subtitle || '',
      poster: meta.poster || '',
      seriesId: meta.seriesId || '',
      seriesTitle: meta.seriesTitle || '',
      season: meta.season ?? null,
      episode: meta.episode ?? null,
      status: 'queued',
      progress: 0,
      bytes: 0,
      total: 0,
      size: 0,
      error: null,
      createdAt: Date.now(),
    },
  }
  emit()
  queue.push(key)
  pump()
  return 'started'
}

/** Remove a queued/running/finished download and its file. */
export async function removeDownload(key) {
  const item = items[key]
  if (!item) return

  const qi = queue.indexOf(key)
  if (qi >= 0) queue.splice(qi, 1)

  if (item.status === 'downloading' && running === key) {
    // The native plugin cannot abort a transfer: the item disappears now and
    // its file is deleted as soon as the transfer ends. The queue moves on.
    running = null
    runningToken = null
  }

  const rest = { ...items }
  delete rest[key]
  items = rest
  emit()
  persist()
  await removeFile(item.relPath)
  pump()
}

export async function removeAllDownloads() {
  for (const key of Object.keys(items)) {
    await removeDownload(key)
  }
}

export async function retryDownload(key) {
  const item = items[key]
  if (!item || item.status !== 'error') return
  patch(key, { status: 'queued', error: null, progress: 0, bytes: 0 })
  queue.push(key)
  pump()
}

export const formatBytes = (bytes) => {
  const n = Number(bytes) || 0
  if (n <= 0) return '0 MB'
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  if (n < 1024 * 1024 * 1024) return `${Math.round(n / (1024 * 1024))} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}
