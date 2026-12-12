import { describe, expect, it } from 'vitest'
import { advancedProfile, buildProfile } from './profile.ts'

const character = {
  className: 'warrior',
  name: 'Testwarrior',
  spec: 'arms',
  level: 90,
  race: 'dwarf',
  fields: { talents: 'CcEA' },
  gear: { head: ',id=1,bonus_id=2' },
  items: [],
}
const options = { fightStyle: 'Patchwerk', maxTime: 300, targets: 1, targetError: 0.2 } as const

describe('buildProfile', () => {
  it('appends extra lines at the end', () => {
    expect(buildProfile(character, options, ['calculate_scale_factors=1'])).toMatch(/target_error=0.2\ncalculate_scale_factors=1\n$/)
  })

  it('writes character, gear and options', () => {
    const profile = buildProfile(character, options)
    expect(profile).toBe(
      [
        'warrior="Testwarrior"',
        'spec=arms',
        'level=90',
        'race=dwarf',
        'talents=CcEA',
        'head=,id=1,bonus_id=2',
        'fight_style=Patchwerk',
        'max_time=300',
        'desired_targets=1',
        'target_error=0.2',
        '',
      ].join('\n'),
    )
  })
  it('writes the chosen consumables after the character, an oil on both hands', () => {
    const profile = buildProfile(character, { ...options, consumables: { flask: 'flask_of_the_magisters_2', oil: 'oil_of_dawn_2' } })
    expect(profile).toContain('head=,id=1,bonus_id=2\nflask=flask_of_the_magisters_2\ntemporary_enchant=main_hand:oil_of_dawn_2/off_hand:oil_of_dawn_2\nfight_style=')
  })
})

describe('advancedProfile', () => {
  it('puts the form options before the input', () => {
    expect(advancedProfile('actions=auto_attack', options)).toBe(
      'fight_style=Patchwerk\nmax_time=300\ndesired_targets=1\ntarget_error=0.2\nactions=auto_attack\n',
    )
  })

  it.each(['raid_events+=/adds,count=3', 'max_time=200 fight_style=HecticAddCleave'])(
    'leaves out the form fight style when the input sets %s',
    (input) => {
      expect(advancedProfile(input, options)).not.toContain('fight_style=Patchwerk')
    },
  )
})
