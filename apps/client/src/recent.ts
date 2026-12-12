import { readStored, writeStored } from './storage.ts'

// Characters simmed in this browser, newest first, to switch between without pasting again.
export type RecentCharacter = { name: string; className: string; realm: string; text: string }

const STORAGE_KEY = 'recent-characters'
const MAX_CHARACTERS = 6

export const readRecent = (): RecentCharacter[] => readStored(STORAGE_KEY, (stored) => (Array.isArray(stored) ? stored : []))

// The same character (name and realm) keeps one entry, with its latest text.
export const addRecent = (character: RecentCharacter) => {
  const others = readRecent().filter((entry) => entry.name !== character.name || entry.realm !== character.realm)
  writeStored(STORAGE_KEY, [character, ...others].slice(0, MAX_CHARACTERS))
}
