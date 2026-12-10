import { describe, expect, it } from 'vitest'
import { buildProfile } from './profile.ts'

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
  it('adds scale factor lines for stat weights', () => {
    expect(buildProfile(character, options, 'statweights')).toContain(
      'calculate_scale_factors=1\nscale_only=strength,crit,haste,mastery,versatility\n',
    )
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
})
