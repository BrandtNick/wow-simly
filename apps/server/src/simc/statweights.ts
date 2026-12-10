import { z } from 'zod'
import type { Character, Stat, StatWeights } from 'shared'

type Primary = 'strength' | 'agility' | 'intellect'

const strengthClasses = new Set(['warrior', 'deathknight'])
const intellectClasses = new Set(['mage', 'warlock', 'priest', 'evoker'])
const intellectSpecs = new Set([
  'paladin:holy', 'shaman:elemental', 'shaman:restoration', 'monk:mistweaver',
  'druid:balance', 'druid:restoration', 'demonhunter:devourer',
])

export const primaryStat = ({ className, spec }: Pick<Character, 'className' | 'spec'>): Primary => {
  if (strengthClasses.has(className) || (className === 'paladin' && spec !== 'holy')) return 'strength'
  if (intellectClasses.has(className) || intellectSpecs.has(`${className}:${spec}`)) return 'intellect'
  return 'agility'
}

export const statWeightLines = (character: Character): string[] => [
  'calculate_scale_factors=1',
  `scale_only=${primaryStat(character)},crit,haste,mastery,versatility`,
]

// json2 keys -> stat names. SP and other zero-only keys are left out.
const statKeys: Record<string, Stat> = {
  Str: 'Strength', Agi: 'Agility', Int: 'Intellect',
  Crit: 'Crit', Haste: 'Haste', Mastery: 'Mastery', Vers: 'Versatility',
}

const primaryName: Record<Primary, Stat> = { strength: 'Strength', agility: 'Agility', intellect: 'Intellect' }

const pawnStat: Record<Stat, string> = {
  Strength: 'Strength', Agility: 'Agility', Intellect: 'Intellect',
  Crit: 'CritRating', Haste: 'HasteRating', Mastery: 'MasteryRating', Versatility: 'Versatility',
}

// "beast_mastery" -> "BeastMastery"
const pawnName = (value: string) =>
  value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')

const pawnClass: Record<string, string> = { demonhunter: 'DemonHunter', deathknight: 'DeathKnight' }

const ScaleFactors = z.object({
  sim: z.object({
    players: z.array(z.object({ scale_factors: z.record(z.string(), z.number()) })).min(1),
  }),
})

export const parseStatWeights = (json: unknown, character: Character): StatWeights => {
  const factors = ScaleFactors.parse(json).sim.players[0]!.scale_factors
  const primary = primaryName[primaryStat(character)]
  const values = Object.entries(factors).flatMap(([key, value]) => {
    const stat = statKeys[key]
    return stat && (value !== 0 || stat === primary) ? [{ stat, value }] : []
  })
  const primaryValue = values.find((weight) => weight.stat === primary)?.value || 1
  const weights = values
    .map((weight) => ({ ...weight, normalized: weight.value / primaryValue }))
    .sort((a, b) => b.value - a.value)

  const stats = weights.map((weight) => `${pawnStat[weight.stat]}=${weight.normalized.toFixed(2)}`).join(', ')
  const spec = pawnName(character.spec)
  const className = pawnClass[character.className] ?? pawnName(character.className)
  const pawn = `( Pawn: v1: "${character.name}-${spec}": Class=${className}, Spec=${spec}, ${stats} )`
  return { weights, pawn }
}
