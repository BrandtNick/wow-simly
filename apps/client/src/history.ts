import type { JobType } from 'shared/options'

// Sims started in this browser, newest first. No accounts, so history is per browser.
export type HistoryEntry = { id: string; type: JobType; name: string; className?: string; createdAt: string }

const STORAGE_KEY = 'history'
const MAX_ENTRIES = 50

export const readHistory = (): HistoryEntry[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export const addToHistory = (entry: HistoryEntry) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...readHistory()].slice(0, MAX_ENTRIES)))
