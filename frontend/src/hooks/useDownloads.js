import { useSyncExternalStore } from 'react'
import { subscribe, getSnapshot, makeKey } from '../services/offlineDownloads'

// Whole download list (re-renders on every change).
export const useDownloadStore = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

// One movie / episode.
export const useDownloadItem = (kind, id) => {
  const store = useDownloadStore()
  return store.items[makeKey(kind, id)]
}
