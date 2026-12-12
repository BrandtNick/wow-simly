import { describe, expect, it } from 'vitest'
import type { Character } from 'shared'
import { consumableError, emptyCatalog, socketCount, withItemData } from './catalog.ts'
import type { ServerCatalog } from './catalog.ts'

const catalog: ServerCatalog = {
  ...emptyCatalog,
  sockets: { items: { 268265: 1 }, bonuses: { 13668: 1, 13750: 1 } },
  twoHand: [1001],
  oneHand: [1002],
}

describe('catalog', () => {
  it('counts base sockets plus sockets from bonus ids', () => {
    expect(socketCount(catalog, ',id=268265,bonus_id=13335/13848')).toBe(1)
    expect(socketCount(catalog, ',id=272228,bonus_id=6652/12841/13668')).toBe(1)
    expect(socketCount(catalog, ',id=268265,bonus_id=13668/13750')).toBe(3)
    expect(socketCount(catalog, ',id=5')).toBe(0)
  })

  it('adds sockets and weapon hands to items', () => {
    const character = {
      items: [
        { key: 'bag:0', slot: 'main_hand', item: ',id=1001', name: 'Axe', itemLevel: 300, source: 'bag' },
        { key: 'bag:1', slot: 'main_hand', item: ',id=1002', name: 'Dagger', itemLevel: 300, source: 'bag' },
        { key: 'bag:2', slot: 'neck', item: ',id=268265', name: 'Neck', itemLevel: 300, source: 'bag' },
      ],
    } as Character
    expect(withItemData(catalog, character).items.map(({ sockets, hands }) => ({ sockets, hands }))).toEqual([
      { sockets: 0, hands: 2 },
      { sockets: 0, hands: 1 },
      { sockets: 1, hands: undefined },
    ])
  })
})

describe('consumableError', () => {
  const withFlask: ServerCatalog = {
    ...emptyCatalog,
    consumables: { ...emptyCatalog.consumables, flask: [{ token: 'flask_of_the_magisters_2', name: 'Flask of the Magisters' }] },
  }
  const options = { fightStyle: 'Patchwerk', maxTime: 300, targets: 1, targetError: 0.2 } as const

  it('accepts consumables the catalog offers, and none at all', () => {
    expect(consumableError(withFlask, { ...options, consumables: { flask: 'flask_of_the_magisters_2' } })).toBeNull()
    expect(consumableError(withFlask, options)).toBeNull()
  })

  it('names a consumable the catalog does not offer', () => {
    expect(consumableError(withFlask, { ...options, consumables: { food: 'mystery_meat' } })).toBe('Food "mystery_meat" is not available')
  })
})
