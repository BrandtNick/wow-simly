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
    expect(result.buffs.length).toBeLessThanOrEqual(20)
    expect(result.timeline.length).toBeGreaterThan(250)
  })

  it('rejects output that is not a json2 report', () => {
    expect(() => parseQuickSimResult({ sim: {} })).toThrow()
  })
})
