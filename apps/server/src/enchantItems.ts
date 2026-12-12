import type { FastifyBaseLogger } from 'fastify'
import type { Collection } from 'mongodb'
import { z } from 'zod'
import type { Blizzard } from './blizzard/client.ts'
import type { ServerEnchant } from './catalog.ts'
import { mapLimit } from './limit.ts'

// Enchant id -> the item that applies it (a scroll, kit or spellthread), so the web app can show
// that item's Wowhead tooltip. SimC's data has no such link, so it comes from the Blizzard API once
// per enchant and is kept here; a new season looks up only its new enchants.
type EnchantItemDoc = { _id: number; itemId: number }
export type EnchantItems = Collection<EnchantItemDoc>

export const loadEnchantItems = async (collection: EnchantItems): Promise<Record<number, number>> =>
  Object.fromEntries((await collection.find().toArray()).map(({ _id, itemId }) => [_id, itemId]))

const Search = z.object({
  results: z.array(z.object({ data: z.object({ id: z.number(), name: z.record(z.string(), z.string()).optional() }) })).default([]),
})

// Letters and digits only, so the item "Enchant Weapon - Berserker's Rage" matches simc's
// "enchant_weapon__berserkers_rage".
const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')

// Blizzard's item search matches words loosely, so a name is searched newest first and matched
// exactly. Each enchant has two items, one per rank; the newer one is the better rank.
export const findEnchantItem = async (blizzard: Blizzard, { token, lookup }: ServerEnchant) => {
  if (!token || !lookup) return null
  const query = new URLSearchParams({ 'name.en_US': lookup, orderby: 'id:desc', _pageSize: '1000' })
  const { results } = await blizzard.get(`/data/wow/search/item?${query}`, Search)
  return results.find(({ data }) => letters(data.name?.en_US ?? '') === letters(token))?.data.id ?? null
}

type SyncDeps = {
  collection: EnchantItems
  enchants: ServerEnchant[]
  find: (enchant: ServerEnchant) => Promise<number | null>
  log: FastifyBaseLogger
}

// Looks up the enchants not kept yet, a few at a time. Each search is large (about 2 MB),
// so this runs in the background and only for what is missing.
export const syncEnchantItems = async ({ collection, enchants, find, log }: SyncDeps) => {
  try {
    const known = await loadEnchantItems(collection)
    const missing = enchants.filter((enchant) => enchant.lookup && known[enchant.id] === undefined)
    if (missing.length === 0) return
    const found = await mapLimit(missing, 4, async (enchant) => ({ id: enchant.id, itemId: await find(enchant) }))
    const docs = found.filter((entry): entry is { id: number; itemId: number } => entry.itemId !== null)
    await Promise.all(docs.map(({ id, itemId }) => collection.replaceOne({ _id: id }, { itemId }, { upsert: true })))
    log.info({ found: docs.length, missing: missing.length }, 'enchant items synced')
  } catch (error) {
    log.error(error, 'enchant item sync failed')
  }
}
