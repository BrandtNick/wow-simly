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
})
