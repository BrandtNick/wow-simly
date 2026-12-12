import { describe, expect, it } from 'vitest'
import type { Blizzard } from './blizzard/client.ts'
import { findEnchantItem } from './enchantItems.ts'

// A Blizzard client that answers every search with these items, newest first.
const searchReturning = (items: { id: number; name: string }[]): Blizzard => ({
  get: async (_path, schema) => schema.parse({ results: items.map(({ id, name }) => ({ data: { id, name: { en_US: name } } })) }),
})

describe('findEnchantItem', () => {
  const enchant = { id: 7983, name: "Berserker's Rage", slot: 'weapon', token: 'enchant_weapon__berserkers_rage', lookup: "Enchant Weapon - Berserker's Rage" } as const

  it('takes the newest item whose name matches the enchant exactly', async () => {
    const blizzard = searchReturning([
      { id: 250000, name: 'Berserker Rage Bracers' },
      { id: 243973, name: "Enchant Weapon - Berserker's Rage" },
      { id: 243972, name: "Enchant Weapon - Berserker's Rage" },
    ])
    expect(await findEnchantItem(blizzard, enchant)).toBe(243973)
  })

  it('finds nothing without a match, or without a name to look up', async () => {
    expect(await findEnchantItem(searchReturning([{ id: 1, name: 'Berserking' }]), enchant)).toBeNull()
    expect(await findEnchantItem(searchReturning([]), { id: 1, name: 'Old', slot: 'head' })).toBeNull()
  })
})
