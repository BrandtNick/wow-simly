import {
  buildVariants,
  canonicalSlot,
  comboChanges,
  comboDimensions,
  itemOption,
  mergeVariants,
  variantDimensions,
  type Combo,
  type GearItem,
  type TopGearSetup,
  type Variant,
} from 'shared/gear'
import { enchantSlotLabels, type EnchantSlot } from 'shared/options'
import type { Catalog, TopGearCombo } from 'shared'
import { readProfilesets, type SimDps } from './profilesets.ts'

// One thing to sim: a combination of items with one variant of gems and enchants.
export type Entry = { combo: Combo; variant: Variant }

export type TopGearContext = {
  setup: TopGearSetup
  equipped: GearItem[] // the character's equipped items
  catalog: Catalog
}

const enchantGroups: Record<string, EnchantSlot> = {
  head: 'head',
  shoulder: 'shoulder',
  chest: 'chest',
  legs: 'legs',
  feet: 'feet',
  finger1: 'finger',
  finger2: 'finger',
  main_hand: 'weapon',
  off_hand: 'weapon',
}

const withoutOption = (item: string, key: string) => item.replace(new RegExp(`,${key}=[^,]*`, 'g'), '')
const withOption = (item: string, key: string, value: string) => `${withoutOption(item, key)},${key}=${value}`
const hasEnchant = (item: string) => itemOption(item, 'enchant_id') !== undefined || itemOption(item, 'enchant') !== undefined
const gemIds = (item: string) => (itemOption(item, 'gem_id') ?? '').split('/').filter(Boolean).map(Number)

export const entries = (combos: Combo[], setup: TopGearSetup): Entry[] => {
  const variants = buildVariants(setup)
  return combos.flatMap((combo) => variants.map((variant) => ({ combo, variant })))
}

const epicGemIds = (catalog: Catalog) => new Set(catalog.gems.filter((gem) => gem.epic).map((gem) => gem.id))

// Below the minimum item level, the item is simmed at that level.
const raiseItemLevel = (gear: GearItem, setup: TopGearSetup) =>
  setup.minItemLevel && gear.itemLevel > 0 && gear.itemLevel < setup.minItemLevel
    ? withOption(gear.item, 'ilevel', String(setup.minItemLevel))
    : gear.item

// An item without an enchant gets the one from the item it replaces.
// A shield or held item cannot take a weapon enchant, so off hands keep their own.
const copyEnchant = (item: string, slot: string, source: string | undefined, setup: TopGearSetup) => {
  if (!setup.copyEnchants || !enchantGroups[slot] || slot === 'off_hand') return item
  if (!source || hasEnchant(item) || !hasEnchant(source)) return item
  const id = itemOption(source, 'enchant_id')
  return id ? withOption(item, 'enchant_id', id) : withOption(item, 'enchant', itemOption(source, 'enchant')!)
}

// The variant's enchant for the slot, unless the item has it already.
const applyEnchant = (item: string, slot: string, variant: Variant) => {
  const group = enchantGroups[slot]
  const enchant = group && variant.enchants[group]
  if (!enchant || itemOption(item, 'enchant_id') === String(enchant)) return item
  if (slot === 'off_hand' && !hasEnchant(item)) return item
  return withOption(withoutOption(item, 'enchant'), 'enchant_id', String(enchant))
}

// Gems only go into sockets the item has: simc would count any extra gem.
// Empty sockets take the replaced item's gems, in turn; then the variant swaps gems in.
const applyGems = (item: string, sockets: number, source: string | undefined, variant: Variant, context: TopGearContext) => {
  if (sockets === 0) return item
  const epic = epicGemIds(context.catalog)
  const own = gemIds(item).slice(0, sockets)
  const donors = source ? gemIds(source).filter((id) => !epic.has(id)) : []
  const copied =
    context.setup.copyGems && donors.length > 0 ? Array.from({ length: sockets }, (_, i) => own[i] ?? donors[i % donors.length]!) : own
  const withGem = variant.gem
    ? Array.from({ length: sockets }, (_, i) => (copied[i] !== undefined && epic.has(copied[i]) ? copied[i] : variant.gem!))
    : copied
  const gems = variant.epicGem ? withGem.map((id) => (epic.has(id) ? variant.epicGem! : id)) : withGem
  if (gems.join('/') === gemIds(item).join('/')) return item
  // Armory items list gem stats (gems=...) instead of ids; ids replace them.
  return gems.length > 0 ? withOption(withoutOption(item, 'gems'), 'gem_id', gems.join('/')) : item
}

// The item as it is simmed in this entry. replaced: the equipped item in that slot.
export const finalItem = (gear: GearItem, slot: string, variant: Variant, context: TopGearContext, replaced?: GearItem) => {
  if (gear.item === '') return '' // no off hand
  const source = replaced && replaced !== gear ? replaced.item : undefined
  const raised = raiseItemLevel(gear, context.setup)
  const copied = copyEnchant(raised, slot, source, context.setup)
  const enchanted = applyEnchant(copied, slot, variant)
  return applyGems(enchanted, gear.sockets ?? 0, source, variant, context)
}

// Where an epic gem goes when the gear has none: the first socketed item, in this order.
const EPIC_GEM_SLOTS = ['head', 'neck', 'finger1', 'finger2', 'wrist', 'waist', 'back', 'chest', 'shoulder', 'hands', 'legs', 'feet']

// An epic gem to try when none sits anywhere: it replaces the gem in one socket.
// Items with known gem ids or a single socket come first, so no other gem is lost.
const placeEpicGem = (finals: Map<string, string>, placed: Map<string, GearItem>, gem: number, epic: Set<number>) => {
  if ([...finals.values()].some((item) => gemIds(item).some((id) => epic.has(id)))) return
  const socketed = EPIC_GEM_SLOTS.filter((slot) => (placed.get(slot)?.sockets ?? 0) > 0 && finals.has(slot))
  const slot = socketed.find((s) => gemIds(finals.get(s)!).length > 0 || placed.get(s)!.sockets === 1) ?? socketed[0]
  if (!slot) return
  const gems = gemIds(finals.get(slot)!)
  finals.set(slot, withOption(withoutOption(finals.get(slot)!, 'gems'), 'gem_id', [gem, ...gems.slice(1)].join('/')))
}

// Slot -> simc item string for every slot that differs from the equipped gear.
export const entryChanges = ({ combo, variant }: Entry, context: TopGearContext): [string, string][] => {
  const equipped = new Map(context.equipped.map((item) => [canonicalSlot(item.slot), item]))
  const placed = new Map<string, GearItem>([...equipped, ...combo.map(({ slot, item }): [string, GearItem] => [slot, item])])
  const finals = new Map(
    [...placed]
      .filter(([slot]) => slot !== 'shirt' && slot !== 'tabard')
      .map(([slot, gear]) => [slot, finalItem(gear, slot, variant, context, equipped.get(slot))]),
  )
  if (variant.epicGem) {
    placeEpicGem(finals, placed, variant.epicGem, epicGemIds(context.catalog))
  }
  return [...finals].filter(([slot, final]) => final !== (equipped.get(slot)?.item ?? ''))
}

// Entries that end up with the same gear (a gem or enchant the item already
// has, say) are simmed once: the first one stays.
export const uniqueEntries = (list: Entry[], context: TopGearContext): Entry[] => {
  const seen = new Set<string>()
  return list.filter((entry) => {
    const key = JSON.stringify(entryChanges(entry, context))
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// The profileset for entries[i] is named "c<i>". An entry with no changes is
// the equipped gear, which simc already sims as the baseline player.
export const profilesetLines = (list: Entry[], context: TopGearContext): string[] =>
  list.flatMap((entry, i) => entryChanges(entry, context).map(([slot, item]) => `profileset."c${i}"+=${slot}=${item}`))

export const profilesetCount = (list: Entry[], context: TopGearContext) =>
  list.filter((entry) => entryChanges(entry, context).length > 0).length

export type Ranked = SimDps & { entry: Entry; baseline?: true }

// Baseline plus every profileset, best first.
export const rankEntries = (json: unknown, list: Entry[]): Ranked[] => {
  const { baseline, sets } = readProfilesets(json)
  const ranked = sets.flatMap(({ name, ...dps }): Ranked[] => {
    const entry = name.startsWith('c') && list[Number(name.slice(1))]
    return entry ? [{ entry, ...dps }] : []
  })
  const asIs: Ranked = { entry: { combo: [], variant: { enchants: {} } }, ...baseline, baseline: true }
  return [asIs, ...ranked].sort((a, b) => b.dps - a.dps)
}

// What a variant changes, for the results: "Gems: Flawless Deadly Garnet", "Rings: Thalassian Haste".
export const variantLabels = ({ gem, epicGem, enchants }: Variant, catalog: Catalog): string[] => {
  const gemName = (id: number) => catalog.gems.find((entry) => entry.id === id)?.name ?? `Gem ${id}`
  const enchantName = (id: number) => catalog.enchants.find((entry) => entry.id === id)?.name ?? `Enchant ${id}`
  return [
    ...(gem ? [`Gems: ${gemName(gem)}`] : []),
    ...(epicGem ? [`Epic gem: ${gemName(epicGem)}`] : []),
    ...Object.entries(enchants).map(([slot, id]) => `${enchantSlotLabels[slot as EnchantSlot]}: ${enchantName(id!)}`),
  ]
}

// minItemLevel: every simmed setup had its items raised to it; the baseline is the gear as it is.
export const toTopGearCombo = ({ entry, dps, dpsError, baseline }: Ranked, catalog: Catalog, minItemLevel?: number): TopGearCombo => ({
  dps,
  dpsError,
  changes: comboChanges(entry.combo).map(({ slot, item }) => ({ slot, key: item.key })),
  extras: [...variantLabels(entry.variant, catalog), ...(minItemLevel && !baseline ? [`Item level ${minItemLevel}`] : [])],
})

// Smart Top Gear, for selections too large to sim whole: each change is simmed
// alone, the best ones per dimension survive within a budget, and only their
// combinations are simmed. A dimension is a slot group or a gem or enchant choice;
// its first choice is the current one.

export type Choice = { combo: Combo; variant: Variant }
export type Single = { dimension: number; choice: Choice; entry: Entry }

export const smartDimensions = (items: GearItem[], selected: ReadonlySet<string>, setup: TopGearSetup): Choice[][] => [
  ...comboDimensions(items, selected).map((options) => options.map((combo): Choice => ({ combo, variant: { enchants: {} } }))),
  ...variantDimensions(setup).map((options) => options.map((variant): Choice => ({ combo: [], variant }))),
]

const merge = (choices: Choice[]): Entry => ({
  combo: choices.flatMap((choice) => choice.combo),
  variant: mergeVariants(choices.map((choice) => choice.variant)),
})

// Each non-current choice with everything else as it is.
export const singleChecks = (dimensions: Choice[][]): Single[] =>
  dimensions.flatMap((options, index) =>
    options.slice(1).map((choice) => ({
      dimension: index,
      choice,
      entry: merge(dimensions.map((other, i) => (i === index ? choice : other[0]!))),
    })),
  )

type SurvivorRules = {
  budget: number // most combinations of the survivors
  tolerance: number // DPS a choice may lose alone and still be tried
  keep: (choice: Choice) => boolean // tried whatever it does alone: set pieces
}

// Best choices first, each added while the combinations stay within the budget.
export const pickSurvivors = (dimensions: Choice[][], singles: (Single & { gain: number })[], rules: SurvivorRules) => {
  const combinations = (survivors: Choice[][]) => survivors.reduce((count, options) => count * options.length, 1)
  return singles
    .filter((single) => single.gain > -rules.tolerance || rules.keep(single.choice))
    .sort((a, b) => Number(rules.keep(b.choice)) - Number(rules.keep(a.choice)) || b.gain - a.gain)
    .reduce((survivors, { dimension, choice }) => {
      const grown = survivors.with(dimension, [...survivors[dimension]!, choice])
      return combinations(grown) <= rules.budget ? grown : survivors
    }, dimensions.map((options) => [options[0]!]))
}

// Every combination of one choice per dimension.
export const combine = (dimensions: Choice[][]): Entry[] =>
  dimensions
    .reduce<Choice[][]>((sets, options) => sets.flatMap((set) => options.map((choice) => [...set, choice])), [[]])
    .map(merge)
