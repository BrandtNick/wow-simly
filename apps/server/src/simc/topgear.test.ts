import { describe, expect, it } from 'vitest'
import { defaultTopGearSetup, emptyOffHand, type Combo, type GearItem, type TopGearSetup } from 'shared/gear'
import { noConsumables } from 'shared/options'
import type { Catalog } from 'shared'
import {
  entries,
  entryChanges,
  finalItem,
  profilesetCount,
  profilesetLines,
  rankEntries,
  toTopGearCombo,
  variantLabels,
  uniqueEntries,
  combine,
  pickSurvivors,
  singleChecks,
  type Choice,
  type TopGearContext,
} from './topgear.ts'

const item = (key: string, slot: string, text: string, extra: Partial<GearItem> = {}): GearItem => ({
  key,
  slot,
  item: text,
  name: key,
  itemLevel: 300,
  source: key.startsWith('equipped') ? 'equipped' : 'bag',
  ...extra,
})

const catalog: Catalog = {
  gems: [
    { id: 900, name: 'Powerful Diamond', epic: true },
    { id: 901, name: 'Flawless Deadly Garnet', epic: false },
    { id: 902, name: 'Flawless Quick Peridot', epic: false },
  ],
  enchants: [{ id: 8021, name: 'Thalassian Haste', slot: 'finger' }],
  upgradeTracks: [],
  tier: {},
  socketBonus: null,
  consumables: noConsumables,
}

const head = item('equipped:head', 'head', ',id=1,enchant_id=7961,gem_id=900', { sockets: 1 })
const ring = item('equipped:finger1', 'finger1', ',id=10,enchant_id=8017,gem_id=901', { sockets: 1 })
const bagHead = item('bag:0', 'head', ',id=2')
const bagRing = item('bag:1', 'finger1', ',id=12,bonus_id=13668', { sockets: 1 })
const plainRing = item('bag:2', 'finger1', ',id=13')

const context = (setup: Partial<TopGearSetup> = {}): TopGearContext => ({
  setup: { ...defaultTopGearSetup, ...setup },
  equipped: [head, ring],
  catalog,
})

const combos: Combo[] = [
  [{ slot: 'head', item: head }, { slot: 'finger1', item: ring }],
  [{ slot: 'head', item: bagHead }, { slot: 'finger1', item: ring }],
  [{ slot: 'head', item: bagHead }, { slot: 'finger1', item: bagRing }],
]

describe('profilesetLines', () => {
  it('writes only the changed slots, skipping the equipped combo', () => {
    const plain = context({ copyEnchants: false, copyGems: false })
    const list = entries(combos, plain.setup)
    expect(profilesetLines(list, plain)).toEqual([
      'profileset."c1"+=head=,id=2',
      'profileset."c2"+=head=,id=2',
      'profileset."c2"+=finger1=,id=12,bonus_id=13668',
    ])
    expect(profilesetCount(list, plain)).toBe(2)
  })
})

describe('finalItem', () => {
  it('copies the replaced item\'s enchant and gems into a new item\'s sockets', () => {
    expect(finalItem(bagRing, 'finger1', { enchants: {} }, context(), ring)).toBe(',id=12,bonus_id=13668,enchant_id=8017,gem_id=901')
  })

  it('never adds gems to an item without sockets', () => {
    expect(finalItem(plainRing, 'finger1', { gem: 902, enchants: {} }, context(), ring)).toBe(',id=13,enchant_id=8017')
  })

  it('does not copy a unique epic gem', () => {
    expect(finalItem(bagHead, 'head', { enchants: {} }, context(), head)).toBe(',id=2,enchant_id=7961')
  })

  it('tries a gem in every socket, keeping epic gems', () => {
    expect(finalItem(head, 'head', { gem: 902, enchants: {} }, context(), head)).toBe(head.item)
    expect(finalItem(ring, 'finger1', { gem: 902, enchants: {} }, context(), ring)).toBe(',id=10,enchant_id=8017,gem_id=902')
  })

  it('tries an epic gem where an epic gem sits', () => {
    expect(finalItem(head, 'head', { epicGem: 903, enchants: {} }, context(), head)).toBe(',id=1,enchant_id=7961,gem_id=903')
  })

  it('puts an epic gem into one socket when the gear has none', () => {
    const plain: TopGearContext = { ...context({ copyEnchants: false }), equipped: [ring, { ...head, item: ',id=1,gem_id=902' }] }
    expect(entryChanges({ combo: [], variant: { epicGem: 900, enchants: {} } }, plain)).toEqual([['head', ',id=1,gem_id=900']])
  })

  it('puts it into a one-socket armory item, replacing its gem stats', () => {
    const armory = item('equipped:neck', 'neck', 'periapt,id=5,gems=17haste', { sockets: 1 })
    const plain: TopGearContext = { ...context(), equipped: [armory] }
    expect(entryChanges({ combo: [], variant: { epicGem: 900, enchants: {} } }, plain)).toEqual([['neck', 'periapt,id=5,gem_id=900']])
  })

  it('tries an enchant, but not a weapon enchant on a shield', () => {
    expect(finalItem(ring, 'finger1', { enchants: { finger: 8021 } }, context(), ring)).toBe(',id=10,gem_id=901,enchant_id=8021')
    const shield = item('bag:3', 'off_hand', ',id=30', { hands: 1 })
    expect(finalItem(shield, 'off_hand', { enchants: { weapon: 8041 } }, context())).toBe(',id=30')
  })

  it('leaves an enchant the item already has as it is', () => {
    const hasted = item('equipped:finger1', 'finger1', ',id=10,enchant_id=8021,gem_id=901', { sockets: 1 })
    expect(finalItem(hasted, 'finger1', { enchants: { finger: 8021 } }, context(), hasted)).toBe(hasted.item)
  })

  it('sims entries with the same gear once', () => {
    const hasted = item('equipped:finger1', 'finger1', ',id=10,enchant_id=8021')
    const same: TopGearContext = { ...context({ copyEnchants: false }), equipped: [hasted] }
    const combo: Combo = [{ slot: 'finger1', item: hasted }]
    const list = [{ combo, variant: { enchants: {} } }, { combo, variant: { enchants: { finger: 8021 } } }]
    expect(uniqueEntries(list, same)).toHaveLength(1)
  })

  it('raises items below the minimum item level', () => {
    expect(finalItem({ ...bagHead, itemLevel: 280 }, 'head', { enchants: {} }, context({ minItemLevel: 300, copyEnchants: false }))).toBe(
      ',id=2,ilevel=300',
    )
  })

  it('writes an empty off hand for a two-hander', () => {
    const mainHand = item('equipped:main_hand', 'main_hand', ',id=40', { hands: 1 })
    const offHand = item('equipped:off_hand', 'off_hand', ',id=41', { hands: 1 })
    const staff = item('bag:4', 'main_hand', ',id=42', { hands: 2 })
    const weapons: TopGearContext = { ...context({ copyEnchants: false }), equipped: [mainHand, offHand] }
    const combo: Combo = [{ slot: 'main_hand', item: staff }, { slot: 'off_hand', item: emptyOffHand }]
    expect(entryChanges({ combo, variant: { enchants: {} } }, weapons)).toEqual([
      ['main_hand', ',id=42'],
      ['off_hand', ''],
    ])
  })
})

const json = (results: { name: string; mean: number; mean_error: number }[]) => ({
  sim: {
    players: [{ collected_data: { dps: { mean: 1000, mean_std_dev: 5 } } }],
    profilesets: { results },
  },
})

describe('rankEntries', () => {
  it('ranks the baseline and profilesets by DPS, with variant labels', () => {
    const setup = { ...defaultTopGearSetup, gems: [901] }
    const list = entries(combos.slice(0, 2), setup)
    const ranked = rankEntries(
      json([
        { name: 'c1', mean: 1010, mean_error: 8 },
        { name: 'c3', mean: 1020, mean_error: 9 },
      ]),
      list,
    )
    expect(ranked.map(({ dps }) => dps)).toEqual([1020, 1010, 1000])
    expect(toTopGearCombo(ranked[0]!, catalog)).toEqual({
      dps: 1020,
      dpsError: 9,
      changes: [{ slot: 'head', key: 'bag:0' }],
      extras: ['Gems: Flawless Deadly Garnet'],
    })
  })

  it('labels setups raised to the minimum item level, not the baseline', () => {
    const ranked = rankEntries(json([{ name: 'c0', mean: 1100, mean_error: 9 }]), entries(combos.slice(0, 1), defaultTopGearSetup))
    expect(ranked.map((entry) => toTopGearCombo(entry, catalog, 311).extras)).toEqual([['Item level 311'], []])
  })

  it('labels enchants by slot group', () => {
    expect(variantLabels({ enchants: { finger: 8021 } }, catalog)).toEqual(['Rings: Thalassian Haste'])
  })
})

describe('Smart Top Gear', () => {
  const choice = (key: string, slot = 'head'): Choice => ({ combo: [{ slot, item: item(key, slot, `,id=${key.length}`) }], variant: { enchants: {} } })
  const current = { combo: [], variant: { enchants: {} } }
  const dimensions: Choice[][] = [
    [current, choice('bag:a'), choice('bag:b'), choice('bag:c')],
    [current, { combo: [], variant: { gem: 901, enchants: {} } }],
  ]

  it('checks each change alone, with everything else as it is', () => {
    const singles = singleChecks(dimensions)
    expect(singles).toHaveLength(4)
    expect(singles[3]).toMatchObject({ dimension: 1, entry: { combo: [], variant: { gem: 901 } } })
  })

  it('combines the best changes within the budget, drops losers and keeps set pieces', () => {
    const singles = singleChecks(dimensions)
    const gains = [500, -900, 100, 300] // bag:a, bag:b, bag:c, the gem
    const scored = singles.map((single, i) => ({ ...single, gain: gains[i]! }))
    const keep = (picked: Choice) => picked.combo.some(({ item }) => item.key === 'bag:b')
    const survivors = pickSurvivors(dimensions, scored, { budget: 6, tolerance: 200, keep })
    // bag:b is a set piece: kept despite its loss. Then bag:a (+500) and the gem (+300) fit; bag:c does not.
    expect(survivors[0]!.map((picked) => picked.combo[0]?.item.key ?? 'current')).toEqual(['current', 'bag:b', 'bag:a'])
    expect(survivors[1]).toHaveLength(2)
    expect(combine(survivors)).toHaveLength(6)
  })
})
