import { describe, expect, it } from 'vitest'
import type { Character, DropItem, Instance } from 'shared'
import { dropCandidates, dropProfilesetLines, fits, parseDroptimizer } from './droptimizer.ts'

const zirr: Character = {
  className: 'demonhunter',
  name: 'Zirr',
  spec: 'devourer',
  level: 90,
  race: 'night_elf',
  fields: {},
  gear: { finger1: ',id=10', finger2: ',id=11', main_hand: ',id=20', off_hand: ',id=21' },
  items: [],
}
const havoc: Character = { ...zirr, spec: 'havoc' }
const arms: Character = { ...zirr, className: 'warrior', spec: 'arms', gear: { main_hand: ',id=30' } }

const item = (id: number, inventoryType: string, extra: Partial<DropItem> = {}): DropItem => ({
  id,
  name: `Item ${id}`,
  inventoryType,
  primary: [],
  ...extra,
})

describe('fits', () => {
  it('checks armor type for armor slots only', () => {
    expect(fits(zirr, item(1, 'HEAD', { armor: 'leather' }))).toBe(true)
    expect(fits(zirr, item(1, 'HEAD', { armor: 'plate' }))).toBe(false)
    expect(fits(zirr, item(1, 'CLOAK', { armor: 'cloth' }))).toBe(true)
  })

  it('checks the primary stat when the item has one', () => {
    expect(fits(zirr, item(1, 'TRINKET', { primary: ['intellect'] }))).toBe(true)
    expect(fits(havoc, item(1, 'TRINKET', { primary: ['intellect'] }))).toBe(false)
    expect(fits(havoc, item(1, 'FINGER'))).toBe(true)
  })
})

describe('dropCandidates', () => {
  const instance = (items: DropItem[]): Instance => ({
    id: 1,
    name: 'Raid',
    kind: 'raid',
    encounters: [{ id: 2, name: 'Boss', items }],
  })
  const slots = (character: Character, items: DropItem[]) =>
    dropCandidates(character, instance(items)).map(({ itemId, slot }) => `${itemId}:${slot}`)

  it('tries rings in both slots, but never next to the same ring', () => {
    expect(slots(zirr, [item(12, 'FINGER'), item(11, 'FINGER')])).toEqual(['12:finger1', '12:finger2', '11:finger2'])
  })

  it('tries one-handers in the off hand only for dual wielders', () => {
    expect(slots(zirr, [item(5, 'WEAPON')])).toEqual(['5:main_hand'])
    expect(slots(havoc, [item(5, 'WEAPON')])).toEqual(['5:main_hand', '5:off_hand'])
  })

  it('skips off hands for a character with a two-hander', () => {
    expect(slots(arms, [item(6, 'SHIELD'), item(7, 'TWOHWEAPON')])).toEqual(['7:main_hand'])
  })

  it('marks two-handers', () => {
    expect(dropCandidates(zirr, instance([item(7, 'TWOHWEAPON')]))[0]).toEqual({
      itemId: 7,
      name: 'Item 7',
      encounter: 'Boss',
      slot: 'main_hand',
      twoHand: true,
    })
  })
})

const request = {
  instance: 'Raid',
  difficulty: 'heroic' as const,
  itemLevel: 311,
  candidates: [
    { itemId: 5, name: 'Sword', encounter: 'Boss', slot: 'main_hand', twoHand: false },
    { itemId: 7, name: 'Staff', encounter: 'Boss', slot: 'main_hand', twoHand: true },
  ],
}

describe('dropProfilesetLines', () => {
  it('scales each drop to the item level and empties the off hand for two-handers', () => {
    expect(dropProfilesetLines(request)).toEqual([
      'profileset."d0"+=main_hand=,id=5,ilevel=311',
      'profileset."d1"+=main_hand=,id=7,ilevel=311',
      'profileset."d1"+=off_hand=',
    ])
  })
})

describe('parseDroptimizer', () => {
  it('lists drops best first', () => {
    const json = {
      sim: {
        players: [{ collected_data: { dps: { mean: 1000, mean_std_dev: 5 } } }],
        profilesets: {
          results: [
            { name: 'd0', mean: 990, mean_error: 8 },
            { name: 'd1', mean: 1100, mean_error: 9 },
          ],
        },
      },
    }
    expect(parseDroptimizer(json, request)).toEqual({
      instance: 'Raid',
      difficulty: 'heroic',
      itemLevel: 311,
      drops: [
        { itemId: 7, name: 'Staff', encounter: 'Boss', slot: 'main_hand', dps: 1100, dpsError: 9 },
        { itemId: 5, name: 'Sword', encounter: 'Boss', slot: 'main_hand', dps: 990, dpsError: 8 },
      ],
    })
  })
})
