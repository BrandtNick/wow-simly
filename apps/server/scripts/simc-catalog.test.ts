import { describe, expect, it } from 'vitest'
import {
  enchantName,
  parseConsumables,
  parseEnchantNames,
  parseEnchants,
  parseItemTexts,
  parseItems,
  parseOils,
  parseSocketBonuses,
  parseUpgradeTracks,
  statNote,
  tokenize,
} from './simc-catalog.ts'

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
    // Names from spell_item_enchantment.inc: a display name, or a stat formula for kits and threads.
    const names = parseEnchantNames(
      [
        '  { 8021,      0, -7,   0,  80, 120, 0,   0,   0, {   5,   0,   0 }, {    0,    0,    0 }, {     36,      0,      0 }, {  0.7136f,  0.0000f,  0.0000f },       0, "Enchant Ring - Thalassian Haste |A:Professions-ChatIcon-Quality-12-Tier2:20:20|a" },',
        '  { 8041,      0, -7,   0,  80, 120, 0,   0,   0, {   5,   3,   0 }, {    0,    0,    0 }, {      5, 1229452,      0 }, {  1.2191f,  0.0000f,  0.0000f }, 1229454, "+$k1 Intellect & +$457616s1% Mana |A:Professions-ChatIcon-Quality-12-Tier2:20:20|a" },',
      ].join('\n'),
    )
    expect(parseEnchants(enchants.join('\n'), names)).toEqual([
      { id: 8021, name: 'Thalassian Haste', slot: 'finger', token: 'enchant_ring__thalassian_haste', lookup: 'Enchant Ring - Thalassian Haste' },
      { id: 8041, name: 'Arcane Mastery', slot: 'weapon', token: 'enchant_weapon__arcane_mastery', lookup: 'enchant weapon arcane mastery' },
    ])
    // An apostrophe in the name in game is kept.
    const rage = parseEnchantNames('  { 7983,      0,  0,   0,  80, 120, 0,   0,   0, {   3,   0,   0 }, {    0,    0,    0 }, { 1236728,      0,      0 }, {  0.0000f,  0.0000f,  0.0000f },       0, "Enchant Weapon - Berserker\'s Rage |A:Professions-ChatIcon-Quality-12-Tier2:20:20|a" },')
    expect(parseEnchants('  { 7983,  2,  2, 0x00000000, 0x00000000, "enchant_weapon__berserkers_rage"   },', rage)).toEqual([
      { id: 7983, name: "Berserker's Rage", slot: 'weapon', token: 'enchant_weapon__berserkers_rage', lookup: "Enchant Weapon - Berserker's Rage" },
    ])
  })

  it('names enchants readably', () => {
    expect(enchantName('enchant_ring__eyes_of_the_eagle')).toBe('Eyes of the Eagle')
    expect(enchantName('sunfire_silk_spellthread')).toBe('Sunfire Silk Spellthread')
  })
})

// Consumable rows from SimC's generated files: items, the spells they cast, and spell text.
const consumableItems = [
  '  { "Flask of the Magisters", 241322, 0x00010040, 0x00006000, 0x00, 295, 81, 0, 0, 1, 0, 0, 3, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 2 },',
  '  { "Flask of the Magisters", 241323, 0x00010040, 0x00006000, 0x00, 278, 81, 0, 0, 1, 0, 0, 3, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 1 },',
  '  { "Fleeting Flask of the Magisters", 241330, 0x00010040, 0x00006000, 0x00, 295, 81, 0, 0, 1, 0, 0, 3, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 2 },',
  '  { "Fel-Kissed Filet", 242286, 0x00000040, 0x00006000, 0x00, 90, 90, 0, 0, 3, 0, 0, 5, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Hearty Fel-Kissed Filet", 242758, 0x08000040, 0x00026000, 0x00, 90, 90, 0, 0, 3, 0, 0, 5, 1, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Plain Biscuit", 242999, 0x00000040, 0x00006000, 0x00, 90, 90, 0, 0, 1, 0, 0, 5, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Void-Touched Augment Rune", 259085, 0x00010040, 0x00006000, 0x00, 90, 90, 0, 0, 3, 0, 0, 8, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 0 },',
  '  { "Algari Flask", 212283, 0x00010040, 0x00006000, 0x00, 610, 71, 0, 0, 1, 0, 0, 3, 0, 0, 0.000000f, 0.000000f, 0, 0, 0xffff, 0xffffffffffffffff, { 0, 0, 0 }, 0, 0, 0, 0, 0, 3 },',
].join('\n')
const effects = [
  '  { 1, 1235108, 241322,   0,   0,    0,      -1,      -1 }, // Flask',
  '  { 2, 1235108, 241323,   0,   0,    0,      -1,      -1 }, // Flask',
  '  { 3, 1232490, 242286,   0,   0,    0,      -1,      -1 }, // Refreshment',
  '  { 4, 1232999, 242999,   0,   0,    0,      -1,      -1 }, // Refreshment',
  '  { 5, 1245000, 259085,   0,   0,    0,      -1,      -1 }, // Augment',
].join('\n')
const spellTexts = [
  '  { 1235108, "Increases your Mastery by $s1 for $d.", "Mastery increased by $w1.", 0 },',
  '  { 1232490, "If you spend at least 10 seconds eating, you will become well fed and gain ${$1219179s4*.9} Haste for $d.", 0, 0 },',
  '  { 1232999, "Restores $o1 health over $d.", 0, 0 },',
  '  { 1245000, "Increases your primary stat by $s1 for $d.", 0, 0 },',
].join('\n')
const temporary = [
  '  {  7493,  1,  451869, "algari_mana_oil"              },',
  '  {  8051,  1, 1237008, "thalassian_phoenix_oil"       },',
  '  {  8052,  2, 1237006, "thalassian_phoenix_oil"       },',
  '  {  8046,  1, 1291460, "illusory_adornment__voidtouched" },',
  '  {  8610,  1, 1262121, "weighted_boomshots"           },',
].join('\n')

describe('simc catalog consumables', () => {
  it('names consumables like simc: no apostrophes or hyphens', () => {
    expect(tokenize("Smuggler's Enchanted Edge")).toBe('smugglers_enchanted_edge')
    expect(tokenize('Fel-Kissed Filet')).toBe('felkissed_filet')
    expect(tokenize('Sweet-And-Sour Skewers')).toBe('sweetandsour_skewers')
  })

  it('says what a consumable gives from its spell text', () => {
    expect(statNote('Increases your Mastery by $s1 for $d.')).toBe('Mastery')
    expect(statNote('gain $x Mastery and $y Versatility')).toBe('Mastery and Versatility')
    expect(statNote('Gain $s2 of your highest secondary stat while losing your lowest')).toBe('Highest secondary stat')
    expect(statNote('Increases $pri by $s0 for $d.')).toBe('Primary stat')
    expect(statNote('Restores $o1 health over $d.')).toBeUndefined()
  })

  it('keeps this season\'s consumables at their best rank, plain versions only', () => {
    const { consumables } = parseItems(consumableItems)
    const result = parseConsumables(consumables, parseItemTexts(effects, spellTexts), temporary)
    expect(result.flask).toEqual([{ token: 'flask_of_the_magisters_2', name: 'Flask of the Magisters', itemId: 241322, note: 'Mastery' }])
    expect(result.food).toEqual([{ token: 'felkissed_filet', name: 'Fel-Kissed Filet', itemId: 242286, note: 'Haste' }])
    expect(result.augmentation.map((rune) => rune.token)).toEqual(['void_touched'])
    expect(result.potion).toEqual([])
  })

  it('keeps this season\'s weapon oils and ammo at their best rank, without looks-only adornments', () => {
    expect(parseOils(temporary)).toEqual([
      { token: 'thalassian_phoenix_oil_2', name: 'Thalassian Phoenix Oil', spellId: 1237006 },
      { token: 'weighted_boomshots_1', name: 'Weighted Boomshots', spellId: 1262121, note: 'Hunter ammo' },
    ])
  })
})
