import { readFileSync } from 'node:fs'
import type { Catalog, Character, GearItem } from 'shared'
import { z } from 'zod'
import type { ServerCatalog } from '../scripts/simc-catalog.ts'

// The SimC catalog (scripts/simc-catalog.ts): this season's gems and enchants,
// socket counts and weapon types. Without it Top Gear has no gem or enchant options.

const File = z.object({
  gems: z.array(z.object({ id: z.number(), name: z.string(), epic: z.boolean() })),
  enchants: z.array(z.object({ id: z.number(), name: z.string(), slot: z.enum(['head', 'shoulder', 'chest', 'legs', 'feet', 'finger', 'weapon']) })),
  upgradeTracks: z.array(z.object({ name: z.string(), ranks: z.array(z.number()) })),
  tier: z.record(z.string(), z.record(z.string(), z.object({ id: z.number(), name: z.string() }))),
  socketBonus: z.number().nullable(),
  sockets: z.object({ items: z.record(z.string(), z.number()), bonuses: z.record(z.string(), z.number()) }),
  twoHand: z.array(z.number()),
  oneHand: z.array(z.number()),
})

export const emptyCatalog: ServerCatalog = {
  gems: [],
  enchants: [],
  upgradeTracks: [],
  tier: {},
  socketBonus: null,
  sockets: { items: {}, bonuses: {} },
  twoHand: [],
  oneHand: [],
}

export const loadCatalog = (path: string): ServerCatalog | null => {
  try {
    return File.parse(JSON.parse(readFileSync(path, 'utf8')))
  } catch {
    return null
  }
}

export const publicCatalog = ({ gems, enchants, upgradeTracks, tier, socketBonus }: ServerCatalog): Catalog => ({
  gems,
  enchants,
  upgradeTracks,
  tier,
  socketBonus,
})

const itemId = (item: string) => Number(/(?:^|,)id=(\d+)/.exec(item)?.[1] ?? 0)
const bonusIds = (item: string) => (/(?:^|,)bonus_id=([\d/]+)/.exec(item)?.[1] ?? '').split('/').filter(Boolean).map(Number)

// Sockets like SimC counts them: the base item's plus those its bonus ids add.
export const socketCount = (catalog: ServerCatalog, item: string) =>
  (catalog.sockets.items[itemId(item)] ?? 0) + bonusIds(item).reduce((sum, bonus) => sum + (catalog.sockets.bonuses[bonus] ?? 0), 0)

const hands = (catalog: { twoHand: Set<number>; oneHand: Set<number> }, item: string): 1 | 2 | undefined => {
  const id = itemId(item)
  return catalog.twoHand.has(id) ? 2 : catalog.oneHand.has(id) ? 1 : undefined
}

// Adds socket counts and weapon hands to a parsed character's items.
export const withItemData = (catalog: ServerCatalog, character: Character): Character => {
  const weapons = { twoHand: new Set(catalog.twoHand), oneHand: new Set(catalog.oneHand) }
  const enrich = (item: GearItem): GearItem => ({
    ...item,
    sockets: socketCount(catalog, item.item),
    hands: hands(weapons, item.item),
  })
  return { ...character, items: character.items.map(enrich) }
}
