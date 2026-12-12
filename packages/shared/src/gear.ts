// Top Gear combinations. Shared so the web app's live count and the
// server's cap check use the same rules. No zod import (see options.ts).
import type { EnchantSlot } from './options.ts'
import type { Catalog, TierPiece } from './index.ts'

export type ItemSource = 'equipped' | 'bag' | 'vault'

export type GearItem = {
  key: string // "equipped:head", "bag:3", "vault:0"
  slot: string // as in the export, e.g. "shoulder", "finger1"
  item: string // simc item string, e.g. ",id=1,bonus_id=2"
  name: string
  itemLevel: number
  source: ItemSource
  sockets?: number // from the SimC catalog; absent when unknown
  hands?: 1 | 2 // weapons only: one-handed (or off hand) or two-handed
  derived?: string // a copy Top Gear made: "Hero 6/6", "+ socket" or "Catalyst"
}

// Up to this many combinations Top Gear sims them all. Above it, Smart Top Gear
// sims each change alone first and combines only the best (see the server's topgear.ts).
export const maxCombos = 1000
// Smart Top Gear's own limit: changes to check one at a time.
export const maxSingleChecks = 400

export type GearGroup = { id: string; label: string; slots: string[] }

export const gearGroups: GearGroup[] = [
  { id: 'head', label: 'Head', slots: ['head'] },
  { id: 'neck', label: 'Neck', slots: ['neck'] },
  { id: 'shoulder', label: 'Shoulder', slots: ['shoulder'] },
  { id: 'back', label: 'Back', slots: ['back'] },
  { id: 'chest', label: 'Chest', slots: ['chest'] },
  { id: 'wrist', label: 'Wrist', slots: ['wrist'] },
  { id: 'hands', label: 'Hands', slots: ['hands'] },
  { id: 'waist', label: 'Waist', slots: ['waist'] },
  { id: 'legs', label: 'Legs', slots: ['legs'] },
  { id: 'feet', label: 'Feet', slots: ['feet'] },
  { id: 'rings', label: 'Rings', slots: ['finger1', 'finger2'] },
  { id: 'trinkets', label: 'Trinkets', slots: ['trinket1', 'trinket2'] },
  { id: 'weapons', label: 'Weapons', slots: ['main_hand', 'off_hand'] },
]

const offHandGroup: GearGroup = { id: 'off_hand', label: 'Off hand', slots: ['off_hand'] }

// A two-hander leaves the off hand empty; simc reads "off_hand=" as nothing there.
export const emptyOffHand: GearItem = { key: 'empty:off_hand', slot: 'off_hand', item: '', name: 'No off hand', itemLevel: 0, source: 'bag' }

// Exports and armory imports name two slots differently; this is the one name everything uses.
const slotAliases: Record<string, string> = { shoulders: 'shoulder', wrists: 'wrist' }
export const canonicalSlot = (slot: string) => slotAliases[slot] ?? slot

// simc item strings are ",key=value" lists, e.g. ",id=271456,bonus_id=12854/6652".
export const itemOption = (item: string, key: string) => new RegExp(`(?:^|,)${key}=([^,]*)`).exec(item)?.[1]
export const itemBonusIds = (item: string) => (itemOption(item, 'bonus_id') ?? '').split('/').filter(Boolean).map(Number)

export const groupItems = (items: GearItem[], group: GearGroup) =>
  items.filter((item) => group.slots.includes(canonicalSlot(item.slot)))

export const itemId = (item: GearItem) => itemOption(item.item, 'id') ?? item.key

const isEquippedIn = (item: GearItem, slot: string) => item.source === 'equipped' && canonicalSlot(item.slot) === slot

// One slot per item in a combination.
export type Placement = { slot: string; item: GearItem }
export type Combo = Placement[]

const pairs = <T>(list: T[]): [T, T][] => list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]))

// The ways one group can be filled from its candidate items.
const groupOptions = (group: GearGroup, candidates: GearItem[]): Combo[] => {
  if (group.slots.length === 1) {
    const slot = group.slots[0]!
    const options = candidates.map((item): Combo => [{ slot, item }])
    const hasEquipped = candidates.some((item) => item.source === 'equipped')
    return hasEquipped ? options : [[], ...options]
  }
  const [first, second] = group.slots as [string, string]
  const valid = pairs(candidates).filter(([a, b]) => itemId(a) !== itemId(b)) // unique-equipped
  if (valid.length === 0) return [candidates.map((item, i) => ({ slot: group.slots[i]!, item }))]
  return valid.map(([a, b]) => {
    // Keep equipped items in their own slot so the diff stays small.
    const swap = isEquippedIn(b, first) || isEquippedIn(a, second)
    const [x, y] = swap ? [b, a] : [a, b]
    return [{ slot: first, item: x }, { slot: second, item: y }]
  })
}

// Main hand and off hand together: a two-hander takes no off hand, a one-hander
// pairs with each off hand. Without weapon data (no SimC catalog) two-handers
// cannot be told apart, so only the off hand is swapped.
const weaponOptions = (candidates: GearItem[]): Combo[] => {
  const mains = candidates.filter((item) => canonicalSlot(item.slot) === 'main_hand')
  const offs = candidates.filter((item) => canonicalSlot(item.slot) === 'off_hand')
  if (mains.length === 0 || candidates.some((item) => item.hands === undefined)) return groupOptions(offHandGroup, offs)
  const offEquipped = offs.some((item) => item.source === 'equipped')
  return mains.flatMap((main): Combo[] => {
    const mainHand: Placement = { slot: 'main_hand', item: main }
    if (main.hands === 2) return [offEquipped ? [mainHand, { slot: 'off_hand', item: emptyOffHand }] : [mainHand]]
    return offs.length === 0 ? [[mainHand]] : offs.map((off) => [mainHand, { slot: 'off_hand', item: off }])
  })
}

// Copies are made only when chosen, so they are always tried.
const allGroupOptions = (items: GearItem[], selected: ReadonlySet<string>) =>
  gearGroups.map((group) => {
    const candidates = groupItems(items, group).filter(
      (item) => item.source === 'equipped' || item.derived !== undefined || selected.has(item.key),
    )
    return group.id === 'weapons' ? weaponOptions(candidates) : groupOptions(group, candidates)
  })

export const countCombos = (items: GearItem[], selected: ReadonlySet<string>): number =>
  allGroupOptions(items, selected).reduce((count, options) => count * options.length, 1)

// Every combination; the first one is the equipped gear.
export const buildCombos = (items: GearItem[], selected: ReadonlySet<string>): Combo[] =>
  allGroupOptions(items, selected).reduce<Combo[]>(
    (combos, options) => combos.flatMap((combo) => options.map((option) => [...combo, ...option])),
    [[]],
  )

// Placements that differ from what is equipped in that slot.
export const comboChanges = (combo: Combo): Placement[] => combo.filter(({ slot, item }) => !isEquippedIn(item, slot))

// What Top Gear does besides swapping items. Each gem or enchant to try is a
// variant next to your current setup, so it multiplies the combinations.
export type TopGearSetup = {
  copyEnchants: boolean // new items get the enchant of the item they replace
  copyGems: boolean // and its gems, in their empty sockets
  gems: number[] // gem item ids to try in every socket
  epicGems: number[] // epic (unique) gems to try where an epic gem sits
  enchants: Partial<Record<EnchantSlot, number[]>> // enchant ids to try, per slot group
  minItemLevel?: number // sim items below this item level at it
  upgrades?: Record<string, number> // item key -> upgrade rank to try a copy at
  addSockets?: string[] // item keys to try with one more socket
  catalyst?: string[] // item keys to try as this season's tier piece
}

export const defaultTopGearSetup: TopGearSetup = { copyEnchants: true, copyGems: true, gems: [], epicGems: [], enchants: {} }

// Item copies: an upgrade, an added socket or a Catalyst tier piece. Each is
// tried in place of its item; SimC works out its item level and stats.

const withBonusIds = (item: string, ids: number[]) =>
  /(?:^|,)bonus_id=/.test(item) ? item.replace(/(^|,)bonus_id=[\d/]+/, `$1bonus_id=${ids.join('/')}`) : `${item},bonus_id=${ids.join('/')}`

// The item's upgrade track and rank (1 = lowest), from its bonus ids.
export const upgradeTrack = (item: GearItem, catalog: Catalog) => {
  const ids = itemBonusIds(item.item)
  const found = catalog.upgradeTracks
    .map((track) => ({ track, index: track.ranks.findIndex((rank) => ids.includes(rank)) }))
    .find(({ index }) => index >= 0)
  return found ? { name: found.track.name, rank: found.index + 1, ranks: found.track.ranks } : null
}

const JEWELRY = ['neck', 'finger1', 'finger2']
export const canAddSocket = (item: GearItem, catalog: Catalog) =>
  catalog.socketBonus !== null && JEWELRY.includes(canonicalSlot(item.slot)) && !itemBonusIds(item.item).includes(catalog.socketBonus)

// This season's tier piece for the item's slot, unless the item is a tier piece already.
export const tierPiece = (item: GearItem, className: string, catalog: Catalog): TierPiece | null => {
  const pieces = catalog.tier[className] ?? {}
  const piece = pieces[canonicalSlot(item.slot)]
  const isTier = Object.values(pieces).some((tier) => String(tier.id) === itemId(item))
  return piece && !isTier ? piece : null
}

// The character's items plus the copies the setup asks for.
export const expandItems = (items: GearItem[], setup: TopGearSetup, catalog: Catalog, className: string): GearItem[] => {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const copy = (item: GearItem, key: string, patch: Partial<GearItem>): GearItem => ({
    ...item,
    key: `${item.key}${key}`,
    itemLevel: 0,
    source: item.source === 'equipped' ? 'bag' : item.source,
    ...patch,
  })
  const upgrades = Object.entries(setup.upgrades ?? {}).flatMap(([key, rank]) => {
    const item = byKey.get(key)
    const track = item && upgradeTrack(item, catalog)
    if (!item || !track || rank <= track.rank || rank > track.ranks.length) return []
    const ids = itemBonusIds(item.item).map((id) => (id === track.ranks[track.rank - 1] ? track.ranks[rank - 1]! : id))
    return [copy(item, `@${rank}`, { item: withBonusIds(item.item, ids), derived: `${track.name} ${rank}/${track.ranks.length}` })]
  })
  const sockets = (setup.addSockets ?? []).flatMap((key) => {
    const item = byKey.get(key)
    if (!item || !canAddSocket(item, catalog)) return []
    const ids = [...itemBonusIds(item.item), catalog.socketBonus!]
    return [copy(item, '+socket', { item: withBonusIds(item.item, ids), sockets: (item.sockets ?? 0) + 1, derived: '+ socket' })]
  })
  const tier = (setup.catalyst ?? []).flatMap((key) => {
    const item = byKey.get(key)
    const piece = item && tierPiece(item, className, catalog)
    if (!item || !piece) return []
    return [copy(item, '+tier', { item: item.item.replace(/(^|,)id=\d+/, `$1id=${piece.id}`), name: piece.name, derived: 'Catalyst' })]
  })
  return [...items, ...upgrades, ...sockets, ...tier]
}

// One choice per option; undefined keeps what the item has.
export type Variant = { gem?: number; epicGem?: number; enchants: Partial<Record<EnchantSlot, number>> }

const withCurrent = <T>(choices: T[]): (T | undefined)[] => [undefined, ...choices]

// The enchant slots with at least one enchant picked to try.
const chosenEnchants = (setup: TopGearSetup) =>
  Object.entries(setup.enchants).filter(([, ids]) => ids && ids.length > 0) as [EnchantSlot, number[]][]

export const buildVariants = (setup: TopGearSetup): Variant[] => {
  const enchantChoices = chosenEnchants(setup)
  const enchantSets = enchantChoices.reduce<Variant['enchants'][]>(
    (sets, [slot, ids]) => sets.flatMap((set) => withCurrent(ids).map((id) => (id === undefined ? set : { ...set, [slot]: id }))),
    [{}],
  )
  return withCurrent(setup.gems).flatMap((gem) =>
    withCurrent(setup.epicGems).flatMap((epicGem) => enchantSets.map((enchants) => ({ gem, epicGem, enchants }))),
  )
}

export const countTopGear = (items: GearItem[], selected: ReadonlySet<string>, setup: TopGearSetup) =>
  countCombos(items, selected) * buildVariants(setup).length

// Smart Top Gear works per dimension: a slot group's options, or one gem or enchant
// choice. The first option of each is the current one.

// A slot group's options, the current arrangement first; groups without a choice are left out.
export const comboDimensions = (items: GearItem[], selected: ReadonlySet<string>): Combo[][] =>
  allGroupOptions(items, selected)
    .filter((options) => options.length > 1)
    .map((options) => [...options].sort((a, b) => comboChanges(a).length - comboChanges(b).length))

export const variantDimensions = (setup: TopGearSetup): Variant[][] => {
  const current: Variant = { enchants: {} }
  const enchantChoices = chosenEnchants(setup)
  return [
    [current, ...setup.gems.map((gem): Variant => ({ gem, enchants: {} }))],
    [current, ...setup.epicGems.map((epicGem): Variant => ({ epicGem, enchants: {} }))],
    ...enchantChoices.map(([slot, ids]) => [current, ...ids.map((id): Variant => ({ enchants: { [slot]: id } }))]),
  ].filter((options) => options.length > 1)
}

// One variant from one choice per variant dimension.
export const mergeVariants = (variants: Variant[]): Variant =>
  variants.reduce<Variant>(
    (merged, variant) => ({
      gem: variant.gem ?? merged.gem,
      epicGem: variant.epicGem ?? merged.epicGem,
      enchants: { ...merged.enchants, ...variant.enchants },
    }),
    { enchants: {} },
  )

// How many single checks Smart Top Gear would run: every option that is not the current one.
export const countSingleChecks = (items: GearItem[], selected: ReadonlySet<string>, setup: TopGearSetup) =>
  [...comboDimensions(items, selected), ...variantDimensions(setup)].reduce((sum, options) => sum + options.length - 1, 0)
