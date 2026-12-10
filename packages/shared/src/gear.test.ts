import { describe, expect, it } from 'vitest'
import { buildCombos, comboChanges, countCombos, type GearItem } from './gear.ts'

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
