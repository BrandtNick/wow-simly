import { describe, expect, it } from 'vitest'
import type { Character } from 'shared'
import { armoryArgs, armoryError, importedText, isRealmSlug, realmSlug } from './armory.ts'

describe('realmSlug', () => {
  it('turns realm names into Blizzard slugs', () => {
    expect(realmSlug('Ragnaros')).toBe('ragnaros')
    expect(realmSlug('Argent Dawn')).toBe('argent-dawn')
    expect(realmSlug("Kel'Thuzad")).toBe('kelthuzad')
    expect(realmSlug('Aggra (Português)')).toBe('aggra-portugues')
    expect(isRealmSlug(realmSlug('Ragnaros'))).toBe(true)
    expect(isRealmSlug(realmSlug('a,b'))).toBe(false)
  })
})

describe('armoryArgs', () => {
  it('builds the import options', () => {
    expect(armoryArgs({ region: 'eu', realm: 'Argent Dawn', name: 'Zirr' }, 'id:secret')).toEqual([
      'apikey=id:secret',
      'armory=eu,argent-dawn,zirr',
      'save=profile.simc',
      'iterations=1',
      'threads=1',
    ])
  })
})

describe('armoryError', () => {
  it('explains a missing character', () => {
    const error = "Error: Setup failure: Armory lookup for player 'x': Error response 404 from Blizzard API: Not Found"
    expect(armoryError(error, 'id:secret')).toBe('Character not found. Check the region, realm and name.')
  })

  it('never shows the key', () => {
    expect(armoryError("Error: Option 'apikey' with value 'id:secret' is bad", 'id:secret')).toBe(
      "Armory import failed: Error: Option 'apikey' with value '***' is bad",
    )
  })
})

describe('importedText', () => {
  it('writes the character as an export with a header, region and server', () => {
    const character: Character = {
      className: 'demonhunter',
      name: 'Zirr',
      spec: 'devourer',
      level: 90,
      race: 'night_elf',
      fields: { talents: 'Cgc' },
      gear: { head: 'x,id=1' },
      items: [],
    }
    expect(importedText(character, { region: 'eu', realm: 'Ragnaros', name: 'Zirr' })).toBe(
      '# Zirr - Ragnaros (EU), imported from the armory\n' +
        'demonhunter="Zirr"\nspec=devourer\nlevel=90\nrace=night_elf\ntalents=Cgc\nregion=eu\nserver=ragnaros\nhead=x,id=1\n',
    )
  })
})
