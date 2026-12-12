import { useEffect, useState } from 'react'
import { readStored, writeStored } from './storage.ts'

// useState that survives reloads, kept in this browser's localStorage.
// read turns what was stored into a valid value (stored data can be old or edited).
export const usePersistentState = <T>(key: string, read: (stored: unknown) => T) => {
  const [value, setValue] = useState<T>(() => readStored(key, read))
  useEffect(() => writeStored(key, value), [key, value])
  return [value, setValue] as const
}
