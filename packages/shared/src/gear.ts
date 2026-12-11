// Top Gear combinations. Shared so the web app's live count and the
// server's cap check use the same rules. No zod import (see options.ts).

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
}

// Stage 1 runs every combination at low precision; this keeps it to a few minutes.
export const maxCombos = 1000

export type GearGroup = { id: string; label: string; slots: string[] }

// Main hand is not swapped yet: telling two-handers apart needs item data (Phase 4).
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
  { id: 'off_hand', label: 'Off hand', slots: ['off_hand'] },
]

const slotAliases: Record<string, string> = { shoulders: 'shoulder', wrists: 'wrist' }
const canonicalSlot = (slot: string) => slotAliases[slot] ?? slot

export const groupItems = (items: GearItem[], group: GearGroup) =>
  items.filter((item) => group.slots.includes(canonicalSlot(item.slot)))

export const itemId = (item: GearItem) => item.item.match(/(?:^|,)id=(\d+)/)?.[1] ?? item.key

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

const allGroupOptions = (items: GearItem[], selected: ReadonlySet<string>) =>
  gearGroups.map((group) =>
    groupOptions(group, groupItems(items, group).filter((item) => item.source === 'equipped' || selected.has(item.key))),
  )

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
