// Values kept in this browser's localStorage as JSON.
// read turns what was stored into a valid value: stored data can be missing, old or edited.
export const readStored = <T>(key: string, read: (stored: unknown) => T): T => {
  try {
    const raw = localStorage.getItem(key)
    return read(raw === null ? undefined : JSON.parse(raw))
  } catch {
    return read(undefined)
  }
}

export const writeStored = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
