import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseQuickSimResult } from './result.ts'

const json2 = JSON.parse(readFileSync(new URL('./fixtures/arms.json2.json', import.meta.url), 'utf8'))

describe('parseQuickSimResult', () => {
  const result = parseQuickSimResult(json2)

  it('reads player and dps', () => {
    // 339.3 as shown in game (two-hander counted twice); simc's own gear_ilvl says 338.9.
    expect(result.player).toEqual({ name: 'MID2_Warrior_Arms', spec: 'Arms Warrior', race: 'dwarf', level: 90, itemLevel: 339.3 })
    expect(result.dps).toBeCloseTo(240478.3, 0)
    expect(result.dpsError).toBeCloseTo(523.72 * 1.96, 0)
    expect(result.simc.version).toBe('1210-01')
  })

  it('breaks dps down by ability, summing to the total', () => {
    expect(result.abilities[0]!.dps).toBeGreaterThan(result.abilities.at(-1)!.dps)
    const share = result.abilities.reduce((sum, ability) => sum + ability.share, 0)
    expect(share).toBeCloseTo(1, 1)
    // Auto attacks have an empty spell_name in json2.
    expect(result.abilities.every((ability) => ability.label.length > 0)).toBe(true)
  })

  it('keeps the top buffs and the damage timeline', () => {
    expect(result.buffs.length).toBeGreaterThan(0)
    expect(result.buffs.length).toBeLessThanOrEqual(30)
    expect(result.timeline.length).toBeGreaterThan(250)
  })

  it('rejects output that is not a json2 report', () => {
    expect(() => parseQuickSimResult({ sim: {} })).toThrow()
  })
})

describe('parseQuickSimResult details', () => {
  const full = JSON.parse(readFileSync(new URL('./fixtures/arms.full.json2.json', import.meta.url), 'utf8'))
  const result = parseQuickSimResult(full)

  it('reads hits, crit rate and casts per ability', () => {
    const top = result.abilities[0]!
    expect(top.casts).toBeGreaterThan(0)
    expect(top.hits).toBeGreaterThan(0)
    expect(top.critRate).toBeGreaterThan(0)
    expect(top.critRate).toBeLessThan(1)
    expect(top.averageHit! * top.hits!).toBeCloseTo(top.dps * result.fightLength, -3)
  })

  it('keeps children that add something, and their damage sums to the parent', () => {
    for (const ability of result.abilities) {
      const children = ability.children ?? []
      expect(children.length === 1 && children[0]!.label === ability.label).toBe(false)
      const sum = children.reduce((total, child) => total + child.dps, 0)
      expect(sum).toBeLessThanOrEqual(ability.dps + 1)
    }
  })

  it('reads buffs, procs, resources, stats and the opener', () => {
    expect(result.buffs[0]!.starts).toBeGreaterThan(0)
    expect(result.resources!.map((resource) => resource.name)).toContain('rage')
    const rage = result.resources!.find((resource) => resource.name === 'rage')!
    expect(rage.timeline.length).toBeGreaterThan(250)
    expect(rage.gains.length).toBeGreaterThan(0)
    expect(rage.overflow).toBeGreaterThanOrEqual(0)
    expect(result.stats!.primary.name).toBe('strength')
    expect(result.stats!.secondary.map((stat) => stat.name)).toEqual(['crit', 'haste', 'mastery', 'versatility'])
    expect(result.stats!.secondary.every((stat) => stat.percent >= 0 && stat.percent < 2)).toBe(true)
    expect(result.opener![0]!.time).toBe(0)
    expect(result.opener!.at(-1)!.time).toBeLessThanOrEqual(20)
  })

  it('reads the spread and sim details', () => {
    const { min, median, max } = result.spread!
    expect(min).toBeLessThan(median)
    expect(median).toBeLessThan(max)
    expect(result.details).toMatchObject({ fightStyle: 'Patchwerk', targets: 1, maxTime: 300, gameVersion: '12.1.7.71319' })
    expect(result.details!.events).toBeGreaterThan(0)
  })

  it('keeps item levels per slot, named as in the export', () => {
    expect(result.gear).toMatchObject({ head: 334, shoulder: expect.any(Number), wrist: expect.any(Number) })
    expect(result.gear).not.toHaveProperty('shoulders')
  })
})

describe('parseQuickSimResult robustness', () => {
  const full = JSON.parse(readFileSync(new URL('./fixtures/arms.full.json2.json', import.meta.url), 'utf8'))

  it('leaves out a detail section that has an unexpected shape', () => {
    const changed = structuredClone(full)
    changed.sim.players[0].collected_data.resource_timelines = 'not an object'
    changed.sim.options.dbc = 42
    const result = parseQuickSimResult(changed)
    expect(result.resources).toEqual([])
    expect(result.details!.gameVersion).toBe('')
    expect(result.dps).toBeGreaterThan(0)
  })

  it('explains a report it cannot read', () => {
    expect(() => parseQuickSimResult({ version: 'x', git_revision: 'y', sim: { options: {}, players: [] } })).toThrow(
      /^Could not read the SimC report:/,
    )
  })
})

describe('parseQuickSimResult spell ids', () => {
  const full = JSON.parse(readFileSync(new URL('./fixtures/arms.full.json2.json', import.meta.url), 'utf8'))
  const result = parseQuickSimResult(full)

  it('keeps spell ids for icons, but none for auto attacks', () => {
    expect(result.abilities.filter((ability) => ability.spellId).length).toBeGreaterThan(3)
    const autoAttack = result.abilities.find((ability) => ability.name.startsWith('auto_attack'))
    expect(autoAttack?.spellId).toBeUndefined()
    expect(result.buffs[0]!.spellId).toBeGreaterThan(0)
  })
})

describe('parseQuickSimResult pets', () => {
  const hunter = JSON.parse(readFileSync(new URL('./fixtures/hunter.full.json2.json', import.meta.url), 'utf8'))
  const result = parseQuickSimResult(hunter)

  it('shows each pet as a row with its abilities as parts', () => {
    const pets = result.abilities.filter((ability) => ability.pet)
    expect(pets.length).toBeGreaterThan(3)
    expect(pets.every((pet) => (pet.children ?? []).length > 0)).toBe(true)
    const companion = pets.find((pet) => pet.label === 'animal_companion')!
    expect(companion.dps).toBeCloseTo(companion.children!.reduce((sum, part) => sum + part.dps, 0), 0)
  })

  it('still adds up to the total, with little or nothing left over', () => {
    const share = result.abilities.reduce((sum, ability) => sum + ability.share, 0)
    expect(share).toBeCloseTo(1, 2)
    expect(result.abilities.find((ability) => ability.name === 'other')?.share ?? 0).toBeLessThan(0.01)
  })
})

describe('parseQuickSimResult opener', () => {
  const devourer = JSON.parse(readFileSync(new URL('./fixtures/devourer.full.json2.json', import.meta.url), 'utf8'))
  const opener = parseQuickSimResult(devourer).opener!

  it('gives each cast its spell id and the main resource after it', () => {
    const casts = opener.filter((step) => step.name !== 'wait')
    // SimC's own helper actions, like picking up a soul fragment, are not spells.
    const spells = casts.filter((step) => step.name !== 'pick_up_fragment')
    expect(spells.every((step) => (step.spellId ?? 0) > 0)).toBe(true)
    expect(casts.find((step) => step.name === 'pick_up_fragment')?.spellId).toBeUndefined()
    const reap = casts.find((step) => step.name === 'reap')!
    expect(reap.resource).toMatchObject({ name: 'fury', max: 120 })
    expect(reap.resource!.value).toBeGreaterThanOrEqual(0)
  })

  it('reads older sequences without ids or resources', () => {
    const arms = JSON.parse(readFileSync(new URL('./fixtures/arms.full.json2.json', import.meta.url), 'utf8'))
    const steps = parseQuickSimResult(arms).opener!
    expect(steps.length).toBeGreaterThan(0)
    expect(steps.every((step) => step.spellId === undefined && step.resource === undefined)).toBe(true)
  })
})
