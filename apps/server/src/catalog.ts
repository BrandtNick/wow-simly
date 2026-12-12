import { readFileSync } from 'node:fs'
import type { Catalog, CatalogEnchant, Character, GearItem, SimOptions } from 'shared'
import { itemBonusIds, itemOption } from 'shared/gear'
import { consumableLabels, noConsumables, type ConsumableKind } from 'shared/options'
import { z } from 'zod'

// The SimC catalog (scripts/simc-catalog.ts): this season's gems and enchants,
// socket counts and weapon types. Without it Top Gear has no gem or enchant options.

// The catalog as the server keeps it: the public part plus what only the server needs.
// The server's enchants also keep simc's token and the name of the item that applies them,
// to look that item up on the Blizzard API (enchantItems.ts).
export type ServerEnchant = CatalogEnchant & { token?: string; lookup?: string }

export type ServerCatalog = Omit<Catalog, 'enchants'> & {
  enchants: ServerEnchant[]
  sockets: { items: Record<number, number>; bonuses: Record<number, number> }
  twoHand: number[] // item ids of two-handed weapons
  oneHand: number[] // item ids of one-handed weapons, shields and off-hand items
}

const Consumable = z.object({
  token: z.string().regex(/^[a-z0-9_]{1,64}$/),
  name: z.string(),
  itemId: z.number().optional(),
  spellId: z.number().optional(),
  note: z.string().optional(),
})

const File = z.object({
  // Catalogs built before consumables existed have none.
  consumables: z.object({ flask: z.array(Consumable), potion: z.array(Consumable), food: z.array(Consumable), augmentation: z.array(Consumable), oil: z.array(Consumable) }).default(noConsumables),
  gems: z.array(z.object({ id: z.number(), name: z.string(), epic: z.boolean() })),
  enchants: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      slot: z.enum(['head', 'shoulder', 'chest', 'legs', 'feet', 'finger', 'weapon']),
      token: z.string().optional(),
      lookup: z.string().optional(),
    }),
  ),
  upgradeTracks: z.array(z.object({ name: z.string(), ranks: z.array(z.number()) })),
  tier: z.record(z.string(), z.record(z.string(), z.object({ id: z.number(), name: z.string() }))),
  socketBonus: z.number().nullable(),
  sockets: z.object({ items: z.record(z.string(), z.number()), bonuses: z.record(z.string(), z.number()) }),
  twoHand: z.array(z.number()),
  oneHand: z.array(z.number()),
})

export const emptyCatalog: ServerCatalog = {
  consumables: noConsumables,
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

// What the web app gets. itemIds: enchant id -> the item that applies it, where known.
export const publicCatalog = (
  { consumables, gems, enchants, upgradeTracks, tier, socketBonus }: ServerCatalog,
  itemIds: Record<number, number> = {},
): Catalog => ({
  consumables,
  gems,
  enchants: enchants.map(({ id, name, slot }) => ({ id, name, slot, ...(itemIds[id] ? { itemId: itemIds[id] } : {}) })),
  upgradeTracks,
  tier,
  socketBonus,
})

const itemId = (item: string) => Number(itemOption(item, 'id') ?? 0)

// A chosen consumable the catalog does not offer, as an error message; null when all are known.
export const consumableError = (catalog: ServerCatalog, { consumables = {} }: SimOptions) => {
  const unknown = Object.entries(consumables).find(
    ([kind, token]) => !catalog.consumables[kind as ConsumableKind].some((consumable) => consumable.token === token),
  )
  return unknown ? `${consumableLabels[unknown[0] as ConsumableKind]} "${unknown[1]}" is not available` : null
}

// Sockets like SimC counts them: the base item's plus those its bonus ids add.
export const socketCount = (catalog: ServerCatalog, item: string) =>
  (catalog.sockets.items[itemId(item)] ?? 0) + itemBonusIds(item).reduce((sum, bonus) => sum + (catalog.sockets.bonuses[bonus] ?? 0), 0)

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
