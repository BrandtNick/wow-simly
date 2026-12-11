import { describe, expect, it } from 'vitest'
import { itemId, wowheadData } from './wowhead.ts'

describe('wowheadData', () => {
  it('turns a simc item string into Wowhead link parameters', () => {
    const item = ',id=268249,enchant_id=8021,gem_id=240892/240893,bonus_id=6652/13668,content_tuning=4240'
    expect(itemId(item)).toBe(268249)
    expect(wowheadData(item)).toBe('item=268249&bonus=6652:13668&ench=8021&gems=240892:240893')
  })

  it('keeps an item level override and set pieces', () => {
    expect(wowheadData(',id=270162,ilevel=311', [1, 2])).toBe('item=270162&ilvl=311&pcs=1:2')
  })

  it('does not mistake bonus_id or enchant_id for the item id', () => {
    expect(itemId('name,bonus_id=5,id=7')).toBe(7)
  })
})
