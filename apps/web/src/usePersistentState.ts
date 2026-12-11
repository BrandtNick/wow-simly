import { useEffect, useState } from 'react'

// useState that survives reloads, kept in this browser's localStorage.
// read turns what was stored into a valid value (stored data can be old or edited).
export const usePersistentState = <T>(key: string, read: (stored: unknown) => T) => {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return read(raw === null ? undefined : JSON.parse(raw))
    } catch {
      return read(undefined)
    }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}
