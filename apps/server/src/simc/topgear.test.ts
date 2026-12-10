import { describe, expect, it } from 'vitest'
import type { Combo, GearItem } from 'shared/gear'
import { profilesetCount, profilesetLines, rankCombos, toTopGearCombo } from './topgear.ts'

const item = (key: string, slot: string, id: number): GearItem => ({
  key,
  slot,
  item: `,id=${id}`,
  name: key,
  itemLevel: 300,
  source: key.startsWith('equipped') ? 'equipped' : 'bag',
})

const head = item('equipped:head', 'head', 1)
const bagHead = item('bag:0', 'head', 2)
const ring1 = item('equipped:finger1', 'finger1', 10)
const bagRing = item('bag:1', 'finger1', 12)

const combos: Combo[] = [
  [{ slot: 'head', item: head }, { slot: 'finger1', item: ring1 }],
  [{ slot: 'head', item: bagHead }, { slot: 'finger1', item: ring1 }],
  [{ slot: 'head', item: bagHead }, { slot: 'finger1', item: bagRing }],
]

const json = (results: { name: string; mean: number; mean_error: number }[]) => ({
  sim: {
    players: [{ collected_data: { dps: { mean: 1000, mean_std_dev: 5 } } }],
    profilesets: { results },
  },
})

describe('profilesetLines', () => {
  it('writes only the changed slots, skipping the equipped combo', () => {
    expect(profilesetLines(combos)).toEqual([
      'profileset."c1"+=head=,id=2',
      'profileset."c2"+=head=,id=2',
      'profileset."c2"+=finger1=,id=12',
    ])
    expect(profilesetCount(combos)).toBe(2)
  })
})

describe('rankCombos', () => {
  it('ranks the baseline and profilesets by DPS', () => {
    const ranked = rankCombos(
      json([
        { name: 'c1', mean: 990, mean_error: 8 },
        { name: 'c2', mean: 1020, mean_error: 9 },
      ]),
      combos,
    )
    expect(ranked.map(toTopGearCombo)).toEqual([
      { dps: 1020, dpsError: 9, changes: [{ slot: 'head', key: 'bag:0' }, { slot: 'finger1', key: 'bag:1' }] },
      { dps: 1000, dpsError: 9.8, changes: [] },
      { dps: 990, dpsError: 8, changes: [{ slot: 'head', key: 'bag:0' }] },
    ])
  })

  it('ignores profilesets it did not create', () => {
    expect(rankCombos(json([{ name: 'other', mean: 5000, mean_error: 1 }]), combos)).toHaveLength(1)
  })
})
