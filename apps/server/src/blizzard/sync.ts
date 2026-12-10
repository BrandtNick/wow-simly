import { z } from 'zod'
import type { ArmorType, DropItem, Encounter, Instance, InstanceKind, PrimaryStat } from 'shared'
import type { Blizzard } from './client.ts'

const Ref = z.object({ id: z.number(), name: z.string() })

const ExpansionIndex = z.object({ tiers: z.array(Ref) })
const Expansion = z.object({ raids: z.array(Ref).default([]), dungeons: z.array(Ref).default([]) })
const JournalInstance = z.object({ id: z.number(), name: z.string(), encounters: z.array(Ref).default([]) })
const JournalEncounter = z.object({ id: z.number(), name: z.string(), items: z.array(z.object({ item: Ref })).default([]) })
const Item = z.object({
  id: z.number(),
  name: z.string(),
  inventory_type: z.object({ type: z.string() }),
  item_class: z.object({ id: z.number() }),
  item_subclass: z.object({ id: z.number() }),
  preview_item: z.object({ stats: z.array(z.object({ type: z.object({ type: z.string() }) })).default([]) }).optional(),
})
type Item = z.infer<typeof Item>

// Gear that can be worn; anything else (tokens, mounts, recipes) is skipped.
const equippable = new Set([
  'HEAD', 'NECK', 'SHOULDER', 'CLOAK', 'CHEST', 'ROBE', 'WRIST', 'HAND', 'WAIST', 'LEGS', 'FEET', 'FINGER', 'TRINKET',
  'WEAPON', 'WEAPONMAINHAND', 'TWOHWEAPON', 'RANGED', 'RANGEDRIGHT', 'WEAPONOFFHAND', 'HOLDABLE', 'SHIELD',
])

const ARMOR_CLASS = 4
const armorBySubclass: Record<number, ArmorType> = { 1: 'cloth', 2: 'leather', 3: 'mail', 4: 'plate' }

// Stat types like "INTELLECT" or "AGILITY_OR_STRENGTH"; armor lists every
// primary stat it can have, the active one depends on the wearer's spec.
const primaryStats: PrimaryStat[] = ['strength', 'agility', 'intellect']

export const toDropItem = (item: Item): DropItem | null => {
  if (!equippable.has(item.inventory_type.type)) return null
  const statTypes = (item.preview_item?.stats ?? []).map((stat) => stat.type.type.toLowerCase())
  const armor = item.item_class.id === ARMOR_CLASS ? armorBySubclass[item.item_subclass.id] : undefined
  return {
    id: item.id,
    name: item.name,
    inventoryType: item.inventory_type.type,
    ...(armor && { armor }),
    primary: primaryStats.filter((stat) => statTypes.some((type) => type.includes(stat))),
  }
}

// The Adventure Guide's "Current Season" tier lists this season's raids and
// Mythic+ dungeons, old ones included. Fall back to the newest expansion.
export const pickTier = (tiers: z.infer<typeof Ref>[]) =>
  tiers.find((tier) => /current season/i.test(tier.name)) ?? tiers.reduce((a, b) => (b.id > a.id ? b : a))

// Runs fn over list with at most `limit` calls in flight (Blizzard allows 100/s).
const mapLimit = async <T, R>(list: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
  const results: R[] = []
  let next = 0
  const worker = async () => {
    for (let i = next++; i < list.length; i = next++) results[i] = await fn(list[i]!)
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker))
  return results
}

const CONCURRENCY = 4

export const fetchInstances = async (blizzard: Blizzard): Promise<Instance[]> => {
  const { tiers } = await blizzard.get('/data/wow/journal-expansion/index', ExpansionIndex)
  const tier = pickTier(tiers)
  const { raids, dungeons } = await blizzard.get(`/data/wow/journal-expansion/${tier.id}`, Expansion)
  const refs = [
    ...raids.map((ref) => ({ ...ref, kind: 'raid' as InstanceKind })),
    ...dungeons.map((ref) => ({ ...ref, kind: 'dungeon' as InstanceKind })),
  ]

  const items = new Map<number, Promise<DropItem | null>>()
  const dropItem = (id: number) => {
    if (!items.has(id)) items.set(id, blizzard.get(`/data/wow/item/${id}`, Item).then(toDropItem))
    return items.get(id)!
  }

  const fetched = await mapLimit(refs, 2, async ({ id, kind }): Promise<Instance> => {
    const instance = await blizzard.get(`/data/wow/journal-instance/${id}`, JournalInstance)
    const encounters = await mapLimit(instance.encounters, 2, async (ref): Promise<Encounter> => {
      const encounter = await blizzard.get(`/data/wow/journal-encounter/${ref.id}`, JournalEncounter)
      const drops = await mapLimit(encounter.items, CONCURRENCY, ({ item }) => dropItem(item.id))
      return { id: encounter.id, name: encounter.name, items: drops.filter((drop) => drop !== null) }
    })
    return { id: instance.id, name: instance.name, kind, encounters: encounters.filter((e) => e.items.length > 0) }
  })
  // The guide also lists entries without gear, e.g. a "Keystone Dungeons" overview.
  return fetched.filter((instance) => instance.encounters.length > 0)
}
