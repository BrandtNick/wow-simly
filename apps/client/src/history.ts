import { readStored, writeStored } from './storage.ts'
import type { JobType } from 'shared/options'

// Sims started in this browser, newest first. No accounts, so history is per browser.
export type HistoryEntry = { id: string; type: JobType; name: string; className?: string; createdAt: string }

const STORAGE_KEY = 'history'
const MAX_ENTRIES = 50

export const readHistory = (): HistoryEntry[] => readStored(STORAGE_KEY, (stored) => (Array.isArray(stored) ? stored : []))

export const addToHistory = (entry: HistoryEntry) =>
  writeStored(STORAGE_KEY, [entry, ...readHistory()].slice(0, MAX_ENTRIES))
