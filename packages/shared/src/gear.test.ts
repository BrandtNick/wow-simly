import { describe, expect, it } from 'vitest'
import {
  buildCombos,
  buildVariants,
  comboChanges,
  countCombos,
  countTopGear,
  defaultTopGearSetup,
  emptyOffHand,
  type GearItem,
} from './gear.ts'

const item = (key: string, slot: string, id: number): GearItem => ({
  key,
  slot,
  item: `,id=${id}`,
  name: key,
  itemLevel: 300,
  source: key.split(':')[0] as GearItem['source'],
})

const equipped = [
  item('equipped:head', 'head', 1),
  item('equipped:finger1', 'finger1', 10),
  item('equipped:finger2', 'finger2', 11),
]
const bagHead = item('bag:0', 'head', 2)
const bagRing = item('bag:1', 'finger1', 12)
const all = [...equipped, bagHead, bagRing]

describe('countCombos', () => {
  it('is 1 when nothing is selected', () => {
    expect(countCombos(all, new Set())).toBe(1)
  })

  it('multiplies the options of each slot group', () => {
    // head: 2 options; rings: 3 pairs from 3 rings
    expect(countCombos(all, new Set(['bag:0', 'bag:1']))).toBe(6)
  })

  it('skips ring pairs with the same item id (unique-equipped)', () => {
    const twin = item('bag:2', 'finger1', 10)
    expect(countCombos([...equipped, twin], new Set(['bag:2']))).toBe(2)
  })

  it('treats an empty equipped slot as an option', () => {
    expect(countCombos([item('bag:0', 'neck', 5)], new Set(['bag:0']))).toBe(2)
  })
})

describe('buildCombos', () => {
  it('starts with the equipped gear', () => {
    const [first] = buildCombos(all, new Set(['bag:0', 'bag:1']))
    expect(comboChanges(first!)).toEqual([])
  })

  it('keeps an equipped ring in its own slot', () => {
    const combos = buildCombos(all, new Set(['bag:1']))
    const changes = combos.map((combo) => comboChanges(combo).map(({ slot, item }) => `${slot}=${item.key}`))
    expect(changes).toEqual([[], ['finger2=bag:1'], ['finger1=bag:1']])
  })

  it('matches countCombos', () => {
    const selected = new Set(['bag:0', 'bag:1'])
    expect(buildCombos(all, selected)).toHaveLength(countCombos(all, selected))
  })
})

describe('weapons', () => {
  const weapon = (key: string, slot: string, id: number, hands: 1 | 2): GearItem => ({ ...item(key, slot, id), hands })
  const mainHand = weapon('equipped:main_hand', 'main_hand', 20, 1)
  const offHand = weapon('equipped:off_hand', 'off_hand', 21, 1)
  const staff = weapon('bag:2', 'main_hand', 22, 2)
  const sword = weapon('bag:3', 'main_hand', 23, 1)
  const shield = weapon('bag:4', 'off_hand', 24, 1)

  it('pairs one-handers with each off hand, and gives a two-hander none', () => {
    const items = [mainHand, offHand, staff, sword, shield]
    const combos = buildCombos(items, new Set(['bag:2', 'bag:3', 'bag:4']))
    // 2 one-handers × 2 off hands, plus the staff alone
    expect(combos).toHaveLength(5)
    const staffCombo = combos.find((combo) => combo.some(({ item }) => item === staff))!
    expect(comboChanges(staffCombo).map(({ slot, item }) => [slot, item.key])).toEqual([
      ['main_hand', 'bag:2'],
      ['off_hand', emptyOffHand.key],
    ])
  })

  it('keeps the equipped weapons as the first, unchanged combination', () => {
    const combos = buildCombos([mainHand, offHand, sword], new Set(['bag:3']))
    expect(comboChanges(combos[0]!)).toEqual([])
  })

  it('only swaps the off hand without weapon data', () => {
    const unknown = { ...staff, hands: undefined }
    expect(countCombos([mainHand, offHand, unknown, shield], new Set(['bag:2', 'bag:4']))).toBe(2)
  })
})

describe('variants', () => {
  it('is one, the current setup, by default', () => {
    expect(buildVariants(defaultTopGearSetup)).toEqual([{ gem: undefined, epicGem: undefined, enchants: {} }])
  })

  it('tries each gem and enchant next to the current setup', () => {
    const setup = { ...defaultTopGearSetup, gems: [1, 2], enchants: { finger: [7], weapon: [8, 9] } }
    // gems: current + 2; rings: current + 1; weapon: current + 2
    expect(buildVariants(setup)).toHaveLength(3 * 2 * 3)
    expect(buildVariants(setup)).toContainEqual({ gem: 2, epicGem: undefined, enchants: { finger: 7, weapon: 9 } })
    expect(countTopGear(all, new Set(['bag:0']), setup)).toBe(2 * 18)
  })
})
