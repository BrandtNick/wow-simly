import type { Character, ImportBody } from 'shared'
import { characterLines } from './profile.ts'

// simc fetches the character from the Blizzard profile API itself.

// "Argent Dawn" -> "argent-dawn", "Aggra (Português)" -> "aggra-portugues"
export const realmSlug = (realm: string) =>
  realm
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['()]/g, '')
    .trim()
    .replace(/\s+/g, '-')

export const isRealmSlug = (slug: string) => /^[a-z0-9-]+$/.test(slug)

// One short iteration: simc sims after importing, and only the saved profile is used.
// The key comes first: simc fetches the character while it reads `armory=`.
export const armoryArgs = ({ region, realm, name }: ImportBody, apiKey: string) => [
  `apikey=${apiKey}`,
  `armory=${region},${realmSlug(realm)},${name.toLowerCase()}`,
  'save=profile.simc',
  'iterations=1',
  'threads=1',
]

// simc echoes option values in errors; the key must never reach the client.
export const armoryError = (error: string, apiKey: string) =>
  /\b404\b/.test(error)
    ? 'Character not found. Check the region, realm and name.'
    : `Armory import failed: ${error.replaceAll(apiKey, '***')}`

// region and server lines, as in an addon export, so the results can show the character's render.
export const importedText = (character: Character, { region, realm }: ImportBody) =>
  [
    `# ${character.name} - ${realm} (${region.toUpperCase()}), imported from the armory`,
    ...characterLines({ ...character, fields: { ...character.fields, region, server: realmSlug(realm) } }),
  ].join('\n') + '\n'
