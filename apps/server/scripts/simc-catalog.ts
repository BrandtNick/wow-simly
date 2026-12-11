// Builds data/catalog.json from SimC's generated game data (engine/dbc/generated),
// at Docker build time, so it always matches the SimC commit being built.
// Usage: node simc-catalog.ts <engine/dbc/generated dir> > catalog.json
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CatalogEnchant, CatalogGem, EnchantSlot } from 'shared'

// The current expansion's gems and enchants (Midnight). Update with a new expansion:
// its gems share one item level, and its enchants start at one enchant id.
const GEM_ITEM_LEVEL = 295
const FIRST_ENCHANT_ID = 7934
const BEST_ENCHANT_RANK = 2
// Older items in bags are rare; this keeps the weapon and socket tables small.
const MIN_ITEM_LEVEL = 100

const GEM_CLASS = 3
const WEAPON_CLASS = 2
const ARMOR_CLASS = 4
const FLAWLESS_QUALITY = 3
const EPIC_QUALITY = 4
const SOCKET_BONUS = 6
// Inventory types that take both hands: two-hand weapons, bows, guns and crossbows.
const TWO_HAND_TYPES = new Set([17, 15, 26])
// Inventory types for the off hand that are not weapons: shields and held-in-off-hand items.
const OFF_HAND_ARMOR_TYPES = new Set([14, 23])

const enchantSlotByType: [number, EnchantSlot][] = [
  [1, 'head'],
  [3, 'shoulder'],
  [5, 'chest'],
  [20, 'chest'],
  [7, 'legs'],
  [8, 'feet'],
  [11, 'finger'],
]

export type ServerCatalog = {
  gems: CatalogGem[]
  enchants: CatalogEnchant[]
  sockets: { items: Record<number, number>; bonuses: Record<number, number> }
  twoHand: number[] // item ids of two-handed weapons
  oneHand: number[] // item ids of one-handed weapons, shields and off-hand items
}

// { "Name", id, flags, flags, flags, level, req level, skill, skill level, quality, inventory type, class, subclass, ... { socket colors } ...
const itemPattern =
  /^\s*\{ "((?:[^"\\]|\\.)*)", (\d+), 0x[0-9a-f]+, 0x[0-9a-f]+, 0x[0-9a-f]+, (\d+), \d+, \d+, \d+, (\d+), (\d+), (\d+), \d+,.*?\{ (\d+), (\d+), (\d+) \}/
// { id, bonus id, type, value 1, value 2, ...
const bonusPattern = /^\s*\{\s*\d+,\s*(\d+),\s*(\d+),\s*(-?\d+),/
// { enchant id, rank, item class, inventory type mask, subclass mask, "name" }
const enchantPattern = /^\s*\{\s*(\d+),\s*(\d+),\s*(\d+),\s*(0x[0-9a-f]+),\s*0x[0-9a-f]+,\s*"([^"]+)"/

const smallWords = new Set(['of', 'the', 'and'])

// "enchant_ring__thalassian_haste" -> "Thalassian Haste"; "sunfire_silk_spellthread" -> "Sunfire Silk Spellthread"
export const enchantName = (token: string) =>
  token
    .replace(/^enchant_[a-z]+__/, '')
    .split('_')
    .map((word, i) => (i > 0 && smallWords.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')

const enchantSlot = (itemClass: number, inventoryMask: number): EnchantSlot | null => {
  if (itemClass === WEAPON_CLASS) return 'weapon'
  if (itemClass !== ARMOR_CLASS) return null
  return enchantSlotByType.find(([type]) => inventoryMask & (1 << type))?.[1] ?? null
}

export const parseItems = (text: string) => {
  const gems: CatalogGem[] = []
  const socketItems: Record<number, number> = {}
  const twoHand: number[] = []
  const oneHand: number[] = []
  for (const line of text.split('\n')) {
    const match = itemPattern.exec(line)
    if (!match) continue
    const [, name, id, level, quality, inventory, itemClass, ...sockets] = match
    const [itemId, itemLevel, type, cls] = [Number(id), Number(level), Number(inventory), Number(itemClass)]
    if (cls === GEM_CLASS && itemLevel === GEM_ITEM_LEVEL && Number(quality) >= FLAWLESS_QUALITY) {
      gems.push({ id: itemId, name: name!.replace(/\\"/g, '"'), epic: Number(quality) >= EPIC_QUALITY })
    }
    if (itemLevel < MIN_ITEM_LEVEL) continue
    const socketCount = sockets.filter((color) => color !== '0').length
    if (socketCount > 0) socketItems[itemId] = socketCount
    if (cls === WEAPON_CLASS) (TWO_HAND_TYPES.has(type) ? twoHand : oneHand).push(itemId)
    else if (cls === ARMOR_CLASS && OFF_HAND_ARMOR_TYPES.has(type)) oneHand.push(itemId)
  }
  return { gems: gems.sort((a, b) => Number(b.epic) - Number(a.epic) || a.name.localeCompare(b.name)), socketItems, twoHand, oneHand }
}

export const parseSocketBonuses = (text: string) => {
  const bonuses: Record<number, number> = {}
  for (const line of text.split('\n')) {
    const match = bonusPattern.exec(line)
    if (match && Number(match[2]) === SOCKET_BONUS) bonuses[Number(match[1])] = (bonuses[Number(match[1])] ?? 0) + Number(match[3])
  }
  return bonuses
}

export const parseEnchants = (text: string): CatalogEnchant[] =>
  text.split('\n').flatMap((line) => {
    const match = enchantPattern.exec(line)
    if (!match) return []
    const [, id, rank, itemClass, mask, token] = match
    const slot = enchantSlot(Number(itemClass), Number.parseInt(mask!, 16))
    if (Number(id) < FIRST_ENCHANT_ID || Number(rank) !== BEST_ENCHANT_RANK || !slot) return []
    return [{ id: Number(id), name: enchantName(token!), slot }]
  })

export const buildCatalog = (dir: string): ServerCatalog => {
  const read = (file: string) => readFileSync(join(dir, file), 'utf8')
  const items = parseItems(read('item_data.inc'))
  return {
    gems: items.gems,
    enchants: parseEnchants(read('permanent_enchant.inc')),
    sockets: { items: items.socketItems, bonuses: parseSocketBonuses(read('item_bonus.inc')) },
    twoHand: items.twoHand,
    oneHand: items.oneHand,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(buildCatalog(process.argv[2] ?? '.')))
}
