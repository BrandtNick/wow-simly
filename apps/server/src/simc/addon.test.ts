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

  it('ignores bag items, which are comments', () => {
    expect(parseOk(fixture).character.gear.head).toContain('271456')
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
