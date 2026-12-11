import { describe, expect, it } from 'vitest'
import { enchantName, parseEnchants, parseItems, parseSocketBonuses, parseUpgradeTracks } from './simc-catalog.ts'

// Lines in the format of SimC's engine/dbc/generated files.
const items = [
  '  { "Flawless Masterful Peridot", 240892, 0x00000000, 0x00006000, 0x00, 295, 1, 0, 0, 3, 0, 3, 10, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 4364, 0, 0, 0, 0, 2 },',
  '  { "Powerful Eversong Diamond", 240967, 0x00000000, 0x00006000, 0x00, 295, 1, 0, 0, 4, 0, 3, 9, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 4408, 0, 0, 0, 0, 2 },',
  '  { "Deadly Garnet", 240872, 0x00000000, 0x00006000, 0x00, 295, 1, 0, 0, 2, 0, 3, 5, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 4386, 0, 0, 0, 0, 2 },',
  '  { "Aqirbane Reliquary", 268265, 0x00000000, 0x00002000, 0x00, 219, 90, 0, 0, 4, 2, 4, 0, 1, 0, 0.000000f, 0.000000f, &__item_stats_data[67462], 5, 0xffff, 0xffffffffffffffff, { 7, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Big Axe", 1001, 0x00000000, 0x00002000, 0x00, 219, 90, 0, 0, 4, 17, 2, 1, 1, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Small Dagger", 1002, 0x00000000, 0x00002000, 0x00, 219, 90, 0, 0, 4, 13, 2, 15, 1, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Abyssal Doomhound\'s Relentless Stare", 271537, 0x00001000, 0x00002000, 0x00, 219, 90, 0, 0, 4, 1, 4, 2, 1, 0, 0.000000f, 0.000000f, &__item_stats_data[67893], 4, 0x0800, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 2056, 0, 0, 0 },',
  '  { "Abyssal Doomhound\'s Footpads", 271539, 0x00000000, 0x00002000, 0x00, 219, 90, 0, 0, 4, 8, 4, 2, 1, 0, 0.000000f, 0.000000f, &__item_stats_data[67901], 4, 0x0800, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Tome", 1003, 0x00000000, 0x00002000, 0x00, 219, 90, 0, 0, 4, 23, 4, 0, 1, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
].join('\n')

describe('simc catalog', () => {
  it('keeps this season\'s best gems, epic first', () => {
    expect(parseItems(items).gems).toEqual([
      { id: 240967, name: 'Powerful Eversong Diamond', epic: true },
      { id: 240892, name: 'Flawless Masterful Peridot', epic: false },
    ])
  })

  it('records base sockets and which weapons take both hands', () => {
    const { socketItems, twoHand, oneHand } = parseItems(items)
    expect(socketItems).toEqual({ 268265: 1 })
    expect(twoHand).toEqual([1001])
    expect(oneHand).toEqual([1002, 1003])
  })

  it('finds each class\'s tier pieces by slot', () => {
    expect(parseItems(items).tier).toEqual({
      demonhunter: { head: { id: 271537, name: "Abyssal Doomhound's Relentless Stare" } },
    })
  })

  it('reads this season\'s upgrade tracks, six ranks each', () => {
    const rows = [12841, 12842, 12843, 12844, 12845, 12846, 12847, 12848].map(
      (bonus, i) => `  { ${i}, ${bonus}, 34,     617,     974,       0,       0,  0 },`,
    )
    expect(parseUpgradeTracks(rows.join('\n'))).toEqual([{ name: 'Hero', ranks: [12841, 12842, 12843, 12844, 12845, 12846] }])
  })

  it('counts sockets that bonus ids add', () => {
    const bonuses = ['  {  1, 13668,  6,       1,       7,       0,       0,  0 },', '  {  2, 13668, 26,       5,       0,       0,       0,  1 },', '  {  3, 6652,  0,       0,       0,       0,       0,  0 },']
    expect(parseSocketBonuses(bonuses.join('\n'))).toEqual({ 13668: 1 })
  })

  it('keeps the best rank of this season\'s enchants, by slot', () => {
    const enchants = [
      '  { 8020,  1,  4, 0x00000800, 0x0000001f, "enchant_ring__thalassian_haste"    },',
      '  { 8021,  2,  4, 0x00000800, 0x0000001f, "enchant_ring__thalassian_haste"    },',
      '  { 8041,  2,  2, 0x00000000, 0x00000000, "enchant_weapon__arcane_mastery"    },',
      '  { 8003,  2, 19, 0x20000000, 0x0000001f, "enchant_tool__haranir_finesse"     },',
      '  { 6616,  3,  4, 0x00100020, 0x0000001f, "accelerated_agility"               },',
    ]
    expect(parseEnchants(enchants.join('\n'))).toEqual([
      { id: 8021, name: 'Thalassian Haste', slot: 'finger' },
      { id: 8041, name: 'Arcane Mastery', slot: 'weapon' },
    ])
  })

  it('names enchants readably', () => {
    expect(enchantName('enchant_ring__eyes_of_the_eagle')).toBe('Eyes of the Eagle')
    expect(enchantName('sunfire_silk_spellthread')).toBe('Sunfire Silk Spellthread')
  })
})
