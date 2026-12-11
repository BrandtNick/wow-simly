// Characters simmed in this browser, newest first, to switch between without pasting again.
export type RecentCharacter = { name: string; className: string; realm: string; text: string }

const STORAGE_KEY = 'recent-characters'
const MAX_CHARACTERS = 6

export const readRecent = (): RecentCharacter[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// The same character (name and realm) keeps one entry, with its latest text.
export const addRecent = (character: RecentCharacter) => {
  const others = readRecent().filter((entry) => entry.name !== character.name || entry.realm !== character.realm)
  localStorage.setItem(STORAGE_KEY, JSON.stringify([character, ...others].slice(0, MAX_CHARACTERS)))
}
