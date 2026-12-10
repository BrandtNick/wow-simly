import { describe, expect, it } from 'vitest'
import type { Blizzard } from './client.ts'
import { fetchInstances, pickTier, toDropItem } from './sync.ts'

const item = (id: number, type: string, itemClass: number, subclass: number, stats: string[] = []) => ({
  id,
  name: `Item ${id}`,
  inventory_type: { type, name: type },
  item_class: { id: itemClass },
  item_subclass: { id: subclass },
  preview_item: { stats: stats.map((stat) => ({ type: { type: stat }, value: 10 })) },
})

const responses: Record<string, unknown> = {
  '/data/wow/journal-expansion/index': {
    tiers: [
      { id: 503, name: 'Old Expansion' },
      { id: 505, name: 'Current Season' },
      { id: 514, name: 'New Expansion' },
    ],
  },
  '/data/wow/journal-expansion/505': {
    raids: [{ id: 1, name: 'The Raid' }],
    dungeons: [{ id: 2, name: 'The Dungeon' }, { id: 3, name: 'Keystone Dungeons' }],
  },
  '/data/wow/journal-instance/3': { id: 3, name: 'Keystone Dungeons', encounters: [{ id: 30, name: 'Overview' }] },
  '/data/wow/journal-encounter/30': { id: 30, name: 'Overview', items: [] },
  '/data/wow/journal-instance/1': { id: 1, name: 'The Raid', encounters: [{ id: 10, name: 'Boss' }] },
  '/data/wow/journal-instance/2': { id: 2, name: 'The Dungeon', encounters: [{ id: 20, name: 'Last Boss' }] },
  '/data/wow/journal-encounter/10': {
    id: 10,
    name: 'Boss',
    items: [{ id: 1, item: { id: 100, name: 'Helm' } }, { id: 2, item: { id: 101, name: 'Token' } }],
  },
  '/data/wow/journal-encounter/20': { id: 20, name: 'Last Boss', items: [{ id: 3, item: { id: 100, name: 'Helm' } }] },
  '/data/wow/item/100': item(100, 'HEAD', 4, 2, ['AGILITY', 'INTELLECT', 'STAMINA']),
  '/data/wow/item/101': item(101, 'NON_EQUIP', 15, 0),
}

const fakeBlizzard = () => {
  const paths: string[] = []
  const blizzard: Blizzard = {
    get: async (path, schema) => {
      paths.push(path)
      if (!(path in responses)) throw new Error(`no response for ${path}`)
      return schema.parse(responses[path])
    },
  }
  return { blizzard, paths }
}

describe('toDropItem', () => {
  it('keeps armor type and every primary stat the item can have', () => {
    expect(toDropItem(item(1, 'CHEST', 4, 4, ['STRENGTH', 'INTELLECT', 'STAMINA']))).toEqual({
      id: 1,
      name: 'Item 1',
      inventoryType: 'CHEST',
      armor: 'plate',
      primary: ['strength', 'intellect'],
    })
  })

  it('reads combined stat types', () => {
    expect(toDropItem(item(2, 'TRINKET', 4, 0, ['AGILITY_OR_STRENGTH']))?.primary).toEqual(['strength', 'agility'])
  })

  it('skips items that cannot be worn', () => {
    expect(toDropItem(item(3, 'NON_EQUIP', 15, 0))).toBeNull()
  })
})

describe('pickTier', () => {
  it('prefers the current season, else the newest expansion', () => {
    expect(pickTier([{ id: 503, name: 'Old' }, { id: 505, name: 'Current Season' }, { id: 514, name: 'New' }]).id).toBe(505)
    expect(pickTier([{ id: 514, name: 'New' }, { id: 503, name: 'Old' }]).id).toBe(514)
  })
})

describe('fetchInstances', () => {
  it('builds raids and dungeons with their wearable drops', async () => {
    const { blizzard, paths } = fakeBlizzard()
    const helm = { id: 100, name: 'Item 100', inventoryType: 'HEAD', armor: 'leather', primary: ['agility', 'intellect'] }
    expect(await fetchInstances(blizzard)).toEqual([
      { id: 1, name: 'The Raid', kind: 'raid', encounters: [{ id: 10, name: 'Boss', items: [helm] }] },
      { id: 2, name: 'The Dungeon', kind: 'dungeon', encounters: [{ id: 20, name: 'Last Boss', items: [helm] }] },
    ])
    expect(paths.filter((path) => path === '/data/wow/item/100')).toHaveLength(1)
  })
})
