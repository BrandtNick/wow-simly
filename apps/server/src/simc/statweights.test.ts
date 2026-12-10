import { describe, expect, it } from 'vitest'
import type { Character } from 'shared'
import { parseStatWeights, primaryStat, statWeightLines } from './statweights.ts'

const zirr: Character = {
  className: 'demonhunter',
  name: 'Zirr',
  spec: 'devourer',
  level: 90,
  race: 'night_elf',
  fields: {},
  gear: {},
  items: [],
}

// scale_factors from a real simc run of the devourer.addon.txt fixture.
const json2 = {
  sim: {
    players: [
      { scale_factors: { Int: 54.94, SP: 0, Crit: 36.32, Haste: 42.56, Mastery: 24.28, Vers: 28.8 } },
    ],
  },
}

describe('primaryStat', () => {
  it.each([
    ['warrior', 'fury', 'strength'],
    ['deathknight', 'frost', 'strength'],
    ['paladin', 'retribution', 'strength'],
    ['paladin', 'holy', 'intellect'],
    ['mage', 'frost', 'intellect'],
    ['demonhunter', 'devourer', 'intellect'],
    ['demonhunter', 'havoc', 'agility'],
    ['druid', 'balance', 'intellect'],
    ['druid', 'feral', 'agility'],
    ['shaman', 'enhancement', 'agility'],
    ['evoker', 'augmentation', 'intellect'],
  ])('%s %s -> %s', (className, spec, expected) => {
    expect(primaryStat({ className, spec })).toBe(expected)
  })
})

describe('statWeightLines', () => {
  it('scales only the primary and secondary stats', () => {
    expect(statWeightLines(zirr)).toEqual([
      'calculate_scale_factors=1',
      'scale_only=intellect,crit,haste,mastery,versatility',
    ])
  })
})

describe('parseStatWeights', () => {
  const { weights, pawn } = parseStatWeights(json2, zirr)

  it('normalizes to the primary stat and sorts by value', () => {
    expect(weights.map((weight) => weight.stat)).toEqual(['Intellect', 'Haste', 'Crit', 'Versatility', 'Mastery'])
    expect(weights[0]).toEqual({ stat: 'Intellect', value: 54.94, normalized: 1 })
    expect(weights[1]!.normalized).toBeCloseTo(0.775, 3)
  })

  it('builds a Pawn import string', () => {
    expect(pawn).toBe(
      '( Pawn: v1: "Zirr-Devourer": Class=DemonHunter, Spec=Devourer, Intellect=1.00, HasteRating=0.77, CritRating=0.66, Versatility=0.52, MasteryRating=0.44 )',
    )
  })

  it('names multi-word classes and specs the Pawn way', () => {
    const hunter = { ...zirr, className: 'hunter', spec: 'beast_mastery' }
    const factors = { sim: { players: [{ scale_factors: { Agi: 10, Crit: 5 } }] } }
    expect(parseStatWeights(factors, hunter).pawn).toContain('Class=Hunter, Spec=BeastMastery')
    const dk = { ...zirr, className: 'deathknight', spec: 'frost' }
    expect(parseStatWeights({ sim: { players: [{ scale_factors: { Str: 1 } }] } }, dk).pawn).toContain('Class=DeathKnight')
  })
})
