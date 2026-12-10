import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseAddonString } from './addon.ts'

const fixture = readFileSync(new URL('./fixtures/arms.addon.txt', import.meta.url), 'utf8')

const parseOk = (text: string) => {
  const outcome = parseAddonString(text)
  if (!outcome.ok) throw new Error(outcome.error)
  return outcome
}

describe('parseAddonString', () => {
  it('parses an addon export', () => {
    const { character, warnings } = parseOk(fixture)
    expect(character).toMatchObject({ className: 'warrior', name: 'Testwarrior', spec: 'arms', level: 90, race: 'dwarf' })
    expect(character.fields).toMatchObject({ region: 'eu', server: 'ravencrest', role: 'attack' })
    expect(character.fields.talents).toMatch(/^CcEA/)
    expect(Object.keys(character.gear)).toHaveLength(15)
    expect(character.gear.head).toBe(',id=271456,bonus_id=12854/13335/13750,gem_id=240967,enchant_id=7961')
    expect(warnings).toEqual([])
  })

  it('parses a real export without warnings', () => {
    const real = readFileSync(new URL('./fixtures/devourer.addon.txt', import.meta.url), 'utf8')
    const { character, warnings } = parseOk(real)
    expect(character).toMatchObject({ className: 'demonhunter', name: 'Zirr', spec: 'devourer', race: 'night_elf' })
    expect(Object.keys(character.gear)).toHaveLength(17)
    expect(character.gear.neck).toContain('content_tuning=6015')
    expect(character.gear.waist).toContain('crafted_stats=49/40,crafting_quality=5')
    expect(warnings).toEqual([])
  })

  it('keeps bag items out of the equipped gear', () => {
    expect(parseOk(fixture).character.gear.head).toContain('271456')
  })

  it('lists equipped and bag items with names and item levels', () => {
    const real = readFileSync(new URL('./fixtures/devourer.addon.txt', import.meta.url), 'utf8')
    const { items } = parseOk(real).character
    expect(items.filter((item) => item.source === 'equipped')).toHaveLength(17)
    expect(items.filter((item) => item.source === 'bag')).toHaveLength(15)
    expect(items[0]).toEqual({
      key: 'equipped:head',
      slot: 'head',
      item: ',id=271537,enchant_id=8017,bonus_id=13692/6652/13696/13698/12841',
      name: "Abyssal Doomhound's Relentless Stare",
      itemLevel: 305,
      source: 'equipped',
    })
    expect(items.find((item) => item.key === 'bag:0')).toMatchObject({
      slot: 'head',
      name: "Miststalker's Cowl",
      itemLevel: 295,
    })
  })

  it('reads weekly reward choices as vault items', () => {
    const text = 'warrior="X"\nspec=arms\n### Weekly Reward Choices\n# Big Sword (330)\n# main_hand=,id=5,bonus_id=1\n'
    expect(parseOk(text).character.items).toEqual([
      { key: 'vault:0', slot: 'main_hand', item: ',id=5,bonus_id=1', name: 'Big Sword', itemLevel: 330, source: 'vault' },
    ])
  })

  it('keeps stats, enchants and gems from armory profiles', () => {
    const line =
      'neck=whispering_periapt,id=272228,bonus_id=6652/12841/13668,stats=1572sta_141vers_199mastery,gems=17haste,enchant=enchant_neck__x_2'
    const { character, warnings } = parseOk(`demonhunter="Zirr"\nspec=devourer\n${line}\n`)
    expect(character.gear.neck).toBe(
      'whispering_periapt,id=272228,bonus_id=6652/12841/13668,stats=1572sta_141vers_199mastery,gems=17haste,enchant=enchant_neck__x_2',
    )
    expect(warnings).toEqual([])
  })

  it('ignores commented items outside item sections', () => {
    expect(parseOk('warrior="X"\nspec=arms\n# head=,id=5\n').character.items).toEqual([])
  })

  it('drops file, network and unknown options', () => {
    const { character, warnings } = parseOk(
      [
        'warrior="X"',
        'spec=arms',
        'output=/etc/passwd',
        'html=/tmp/x.html',
        'json2=/tmp/x.json',
        'input=/etc/shadow',
        'armory=us,illidan,x',
        'constructor=x',
        'head=,id=1,html=/tmp/y,bonus_id=1/2',
        'neck=,bonus_id=1',
        'talents=../../etc',
      ].join('\n'),
    )
    expect(character.fields).toEqual({})
    expect(character.gear).toEqual({ head: ',id=1,bonus_id=1/2' })
    expect(warnings).toHaveLength(9)
  })

  it('rejects text without a character', () => {
    expect(parseAddonString('spec=arms')).toEqual({ ok: false, error: 'No character found. Paste the full /simc export.' })
  })

  it('rejects a name that could break out of quotes', () => {
    expect(parseAddonString('warrior="a"\nhtml=x"\nspec=arms').ok).toBe(true)
    expect(parseAddonString('warrior="a" html="x"\nspec=arms').ok).toBe(false)
  })

  it('uses only the first character', () => {
    const { character, warnings } = parseOk('warrior="A"\nspec=arms\nmage="B"\nspec=fire')
    expect(character).toMatchObject({ name: 'A', spec: 'arms' })
    expect(warnings).toEqual(['Only the first character in the paste is used'])
  })
})
