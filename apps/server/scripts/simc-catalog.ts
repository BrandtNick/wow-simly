// Builds data/catalog.json from SimC's generated game data (engine/dbc/generated),
// at Docker build time, so it always matches the SimC commit being built.
// Usage: node simc-catalog.ts <engine/dbc/generated dir> > catalog.json
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CatalogGem, Consumable, ConsumableKind, EnchantSlot, TierPiece, UpgradeTrack } from 'shared'
import type { ServerCatalog, ServerEnchant } from '../src/catalog.ts'

// The current expansion's gems and enchants (Midnight). Update with a new expansion:
// its gems share one item level, and its enchants start at one enchant id.
const GEM_ITEM_LEVEL = 295
const FIRST_ENCHANT_ID = 7934
const BEST_ENCHANT_RANK = 2
// This season's upgrade tracks (bonus type 34 groups), named as in game; each has 6 ranks.
const UPGRADE_TRACKS: Record<number, string> = { 614: 'Adventurer', 615: 'Veteran', 616: 'Champion', 617: 'Hero', 618: 'Myth' }
const UPGRADE_RANKS = 6
// The base item level of this season's tier pieces, and the bonus a jeweler's setting adds.
const TIER_ITEM_LEVEL = 219
const SOCKET_BONUS_ID = 13668

// This season's consumables need a level above the last expansion's cap, and its
// weapon oils and stones start at one temporary enchant id.
const CONSUMABLE_MIN_LEVEL = 81
const FIRST_TEMPORARY_ENCHANT_ID = 7900

const CONSUMABLE_CLASS = 0
const POTION = 1
const FLASK = 3
const FOOD = 5
const OTHER_CONSUMABLE = 8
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

// { "Name", id, flags, flags, flags, level, req level, skill, skill level, quality, inventory type, class, subclass, ... { socket colors } ...
// ... class mask, race mask, { socket colors }, x, y, item set, ...
const itemPattern =
  /^\s*\{ "(?<name>(?:[^"\\]|\\.)*)", (?<id>\d+), 0x[0-9a-f]+, 0x[0-9a-f]+, 0x[0-9a-f]+, (?<level>\d+), (?<reqLevel>\d+), \d+, \d+, (?<quality>\d+), (?<inventory>\d+), (?<itemClass>\d+), (?<subclass>\d+),.*?, (?<classMask>0x[0-9a-f]+), 0x[0-9a-f]+, \{ (?<socket1>\d+), (?<socket2>\d+), (?<socket3>\d+) \}, -?\d+, -?\d+, (?<setId>\d+)/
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

// Class ids by bit in an item's class mask (bit 0 = class 1, warrior).
const classNames = [
  'warrior', 'paladin', 'hunter', 'rogue', 'priest', 'deathknight', 'shaman',
  'mage', 'warlock', 'monk', 'druid', 'demonhunter', 'evoker',
]
// Tier pieces by inventory type, named by the export's slot names.
const tierSlots: Record<number, string> = { 1: 'head', 3: 'shoulder', 5: 'chest', 20: 'chest', 10: 'hands', 7: 'legs' }

// The one class an item is for, or null for items any class can use.
const itemClassName = (mask: number) => (mask > 0 && (mask & (mask - 1)) === 0 ? (classNames[Math.log2(mask)] ?? null) : null)

type ItemRow = {
  id: number
  name: string
  level: number
  reqLevel: number
  subclass: number
  rank: number // crafted quality rank, 0 for items without one
  quality: number
  inventory: number
  itemClass: number
  className: string | null
  setId: number
  sockets: number
}

const itemRow = (line: string): ItemRow | null => {
  const groups = itemPattern.exec(line)?.groups
  if (!groups) return null
  return {
    id: Number(groups.id),
    name: groups.name!.replace(/\\"/g, '"'),
    level: Number(groups.level),
    reqLevel: Number(groups.reqLevel),
    subclass: Number(groups.subclass),
    rank: Number(/(\d+) \},?\s*$/.exec(line)?.[1] ?? 0),
    quality: Number(groups.quality),
    inventory: Number(groups.inventory),
    itemClass: Number(groups.itemClass),
    className: itemClassName(Number.parseInt(groups.classMask!, 16)),
    setId: Number(groups.setId),
    sockets: [groups.socket1, groups.socket2, groups.socket3].filter((color) => color !== '0').length,
  }
}

const isGem = (item: ItemRow) => item.itemClass === GEM_CLASS && item.level === GEM_ITEM_LEVEL && item.quality >= FLAWLESS_QUALITY
const isTwoHand = (item: ItemRow) => item.itemClass === WEAPON_CLASS && TWO_HAND_TYPES.has(item.inventory)
const isOneHand = (item: ItemRow) =>
  (item.itemClass === WEAPON_CLASS && !TWO_HAND_TYPES.has(item.inventory)) ||
  (item.itemClass === ARMOR_CLASS && OFF_HAND_ARMOR_TYPES.has(item.inventory))
const isConsumable = (item: ItemRow) => item.itemClass === CONSUMABLE_CLASS && item.reqLevel >= CONSUMABLE_MIN_LEVEL
const isTierPiece = (item: ItemRow) => item.setId > 0 && item.level === TIER_ITEM_LEVEL && item.className !== null && item.inventory in tierSlots

export const parseItems = (text: string) => {
  const items = text.split('\n').map(itemRow).filter((item) => item !== null)
  const consumables = items.filter(isConsumable)
  const gems = items
    .filter(isGem)
    .map(({ id, name, quality }): CatalogGem => ({ id, name, epic: quality >= EPIC_QUALITY }))
    .sort((a, b) => Number(b.epic) - Number(a.epic) || a.name.localeCompare(b.name))
  // Class -> slot -> piece; a later piece for the same class and slot wins.
  const tier = items
    .filter(isTierPiece)
    .reduce<Record<string, Record<string, TierPiece>>>(
      (tier, { id, name, className, inventory }) => ({
        ...tier,
        [className!]: { ...tier[className!], [tierSlots[inventory]!]: { id, name } },
      }),
      {},
    )
  return {
    gems,
    socketItems: Object.fromEntries(items.filter((item) => item.sockets > 0).map((item) => [item.id, item.sockets])),
    twoHand: items.filter(isTwoHand).map((item) => item.id),
    oneHand: items.filter(isOneHand).map((item) => item.id),
    tier,
    consumables,
  }
}

// { id, bonus id, type, value 1, ... } rows of the item bonus table.
const bonusRows = (text: string) =>
  text.split('\n').flatMap((line) => {
    const match = bonusPattern.exec(line)
    return match ? [{ bonusId: Number(match[1]), type: Number(match[2]), value: Number(match[3]) }] : []
  })

// Bonus id -> sockets it adds (a bonus can add several, one row each).
export const parseSocketBonuses = (text: string) =>
  bonusRows(text)
    .filter((row) => row.type === SOCKET_BONUS)
    .reduce<Record<number, number>>((bonuses, row) => ({ ...bonuses, [row.bonusId]: (bonuses[row.bonusId] ?? 0) + row.value }), {})

const UPGRADE_TRACK_BONUS = 34

// This season's tracks: each group's bonus ids in order are its ranks.
export const parseUpgradeTracks = (text: string): UpgradeTrack[] => {
  const rows = bonusRows(text).filter((row) => row.type === UPGRADE_TRACK_BONUS)
  return Object.entries(UPGRADE_TRACKS).flatMap(([group, name]) => {
    const ranks = rows
      .filter((row) => row.value === Number(group))
      .map((row) => row.bonusId)
      .sort((a, b) => a - b)
      .slice(0, UPGRADE_RANKS)
    return ranks.length === UPGRADE_RANKS ? [{ name, ranks }] : []
  })
}

// { enchant id, ..., "display name |A:quality icon|a" }
const enchantNamePattern = /^\s*\{\s*(\d+),.*"((?:[^"\\]|\\.)*)"\s*\},?\s*$/

// Enchant id -> its name in game ("Enchant Ring - Thalassian Haste"), without the quality icon.
export const parseEnchantNames = (text: string) =>
  new Map(
    text.split('\n').flatMap((line): [number, string][] => {
      const match = enchantNamePattern.exec(line)
      return match ? [[Number(match[1]), match[2]!.replace(/\s*\|A:.*$/, '').trim()]] : []
    }),
  )

// lookup: the name of the item that applies the enchant, to find it on the Blizzard API. Kits and
// spellthreads have a stat formula as their enchant name ("+$k1 Intellect"), so their token is used.
export const parseEnchants = (text: string, names: Map<number, string> = new Map()): ServerEnchant[] =>
  text.split('\n').flatMap((line) => {
    const match = enchantPattern.exec(line)
    if (!match) return []
    const [, id, rank, itemClass, mask, token] = match
    const slot = enchantSlot(Number(itemClass), Number.parseInt(mask!, 16))
    if (Number(id) < FIRST_ENCHANT_ID || Number(rank) !== BEST_ENCHANT_RANK || !slot) return []
    // The name in game keeps apostrophes ("Akil'zon's Swiftness"); a stat formula falls back to the token.
    const display = names.get(Number(id))
    const named = display && !display.includes('$') ? display : null
    const name = named ? named.replace(/^Enchant [\w ]+ - /, '') : enchantName(token!)
    return [{ id: Number(id), name, slot, token: token!, lookup: named ?? token!.replace(/_+/g, ' ') }]
  })

// "Smuggler's Enchanted Edge" -> "smugglers_enchanted_edge", "Fel-Kissed Filet" -> "felkissed_filet",
// as simc names consumables (it drops apostrophes and hyphens).
export const tokenize = (name: string) =>
  name
    .toLowerCase()
    .replace(/['-]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

const STATS = ['Critical Strike', 'Haste', 'Mastery', 'Versatility']

// What a consumable gives, from its spell text: "Mastery", "Primary stat" and the like.
export const statNote = (text: string) => {
  if (/highest secondary stat/i.test(text)) return 'Highest secondary stat'
  if (/primary stat|\$pri\b/i.test(text)) return 'Primary stat'
  const stats = STATS.filter((stat) => text.includes(stat))
  return stats.length > 0 ? stats.join(' and ') : undefined
}

// { id, spell id, item id, ... } and { spell id, "description", ... }
const itemEffectPattern = /^\s*\{\s*\d+,\s*(\d+),\s*(\d+),/
const spellTextPattern = /^\s*\{\s*(\d+), "((?:[^"\\]|\\.)*)"/

// Item id -> the descriptions of the spells it casts.
export const parseItemTexts = (effects: string, spellTexts: string) => {
  const texts = new Map(
    spellTexts.split('\n').flatMap((line): [number, string][] => {
      const match = spellTextPattern.exec(line)
      return match ? [[Number(match[1]), match[2]!]] : []
    }),
  )
  const pairs = effects.split('\n').flatMap((line) => {
    const match = itemEffectPattern.exec(line)
    const text = match && texts.get(Number(match[1]))
    return text ? [{ itemId: Number(match[2]), text }] : []
  })
  return new Map([...Map.groupBy(pairs, (pair) => pair.itemId)].map(([id, group]) => [id, group.map((pair) => pair.text).join(' ')]))
}

const byName = (a: Consumable, b: Consumable) => a.name.localeCompare(b.name)

// One entry per name, at its best crafted rank: simc takes the rank as a suffix ("_2").
const bestRanks = (items: ItemRow[], texts: Map<number, string>): Consumable[] =>
  [...Map.groupBy(items, (item) => item.name).values()]
    .map((group) => {
      const best = group.reduce((a, b) => (b.rank > a.rank ? b : a))
      const note = statNote(texts.get(best.id) ?? '')
      const token = best.rank > 0 ? `${tokenize(best.name)}_${best.rank}` : tokenize(best.name)
      return { token, name: best.name, itemId: best.id, ...(note ? { note } : {}) }
    })
    .sort(byName)

// { enchant id, rank, spell id, "token" }
const temporaryPattern = /^\s*\{\s*(\d+),\s*(\d+),\s*(\d+),\s*"([a-z0-9_]+)"/

// This season's weapon oils, stones and hunter ammo; illusory adornments only change looks.
export const parseOils = (text: string): Consumable[] => {
  const rows = text.split('\n').flatMap((line) => {
    const match = temporaryPattern.exec(line)
    if (!match || Number(match[1]) < FIRST_TEMPORARY_ENCHANT_ID || match[4]!.includes('adornment')) return []
    return [{ rank: Number(match[2]), spellId: Number(match[3]), token: match[4]! }]
  })
  return [...Map.groupBy(rows, (row) => row.token).values()]
    .map((group) => {
      const best = group.reduce((a, b) => (b.rank > a.rank ? b : a))
      return {
        token: best.rank > 0 ? `${best.token}_${best.rank}` : best.token,
        name: enchantName(best.token),
        spellId: best.spellId,
        ...(best.token.endsWith('shots') ? { note: 'Hunter ammo' } : {}),
      }
    })
    .sort(byName)
}

// Flasks, potions and foods with stats, the augment rune and weapon oils. Fleeting and
// Hearty versions do the same as the plain ones, so they are left out.
export const parseConsumables = (items: ItemRow[], texts: Map<number, string>, temporary: string): Record<ConsumableKind, Consumable[]> => {
  const plain = items.filter((item) => !/^(Fleeting|Hearty) /.test(item.name))
  const ofSubclass = (subclass: number) => plain.filter((item) => item.subclass === subclass)
  return {
    flask: bestRanks(ofSubclass(FLASK), texts),
    potion: bestRanks(ofSubclass(POTION), texts),
    food: bestRanks(ofSubclass(FOOD), texts).filter((food) => food.note),
    // simc names runes without "Augment Rune", and with the hyphen as "_": "void_touched".
    augmentation: bestRanks(
      ofSubclass(OTHER_CONSUMABLE).filter((item) => item.name.endsWith(' Augment Rune')),
      texts,
    ).map((rune) => ({ ...rune, token: tokenize(rune.name.replace(/ Augment Rune$/, '').replace(/-/g, ' ')) })),
    oil: parseOils(temporary),
  }
}

export const buildCatalog = (dir: string): ServerCatalog => {
  const read = (file: string) => readFileSync(join(dir, file), 'utf8')
  const items = parseItems(read('item_data.inc'))
  const bonusText = read('item_bonus.inc')
  const socketBonuses = parseSocketBonuses(bonusText)
  const texts = parseItemTexts(read('item_effect.inc'), read('spelltext_data.inc'))
  return {
    consumables: parseConsumables(items.consumables, texts, read('temporary_enchant.inc')),
    gems: items.gems,
    enchants: parseEnchants(read('permanent_enchant.inc'), parseEnchantNames(read('spell_item_enchantment.inc'))),
    upgradeTracks: parseUpgradeTracks(bonusText),
    tier: items.tier,
    socketBonus: socketBonuses[SOCKET_BONUS_ID] === 1 ? SOCKET_BONUS_ID : null,
    sockets: { items: items.socketItems, bonuses: socketBonuses },
    twoHand: items.twoHand,
    oneHand: items.oneHand,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(buildCatalog(process.argv[2] ?? '.')))
}
