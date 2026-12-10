import { z } from 'zod'
import type { Ability, QuickSimResult } from 'shared'

// The subset of simc's json2 report that we use.
const Json2 = z.object({
  version: z.string(),
  git_revision: z.string(),
  sim: z.object({
    options: z.object({ iterations: z.number() }),
    players: z
      .array(
        z.object({
          name: z.string(),
          race: z.string(),
          level: z.number(),
          specialization: z.string(),
          collected_data: z.object({
            fight_length: z.object({ mean: z.number() }),
            dps: z.object({ mean: z.number(), mean_std_dev: z.number() }),
            timeline_dmg: z.object({ data: z.array(z.number()) }),
          }),
          stats: z
            .array(
              z.object({
                name: z.string(),
                spell_name: z.string().optional(),
                school: z.string().optional(),
                type: z.string(),
                compound_amount: z.number(),
              }),
            )
            .default([]),
          buffs: z
            .array(z.object({ name: z.string(), spell_name: z.string().optional(), uptime: z.number() }))
            .default([]),
          gear: z.record(z.string(), z.object({ ilevel: z.number() })).default({}),
        }),
      )
      .min(1),
  }),
})

// simc reports a 95% confidence interval as 1.96 standard errors.
const CONFIDENCE = 1.96
const OTHER_MIN_SHARE = 0.005
const MAX_BUFFS = 20

// WoW counts a two-hander twice when there is no off hand.
const averageItemLevel = (gear: Record<string, { ilevel: number }>): number => {
  const levels = Object.entries(gear)
    .filter(([slot]) => slot !== 'shirt' && slot !== 'tabard')
    .map(([, item]) => item.ilevel)
  if (gear.main_hand && !gear.off_hand) levels.push(gear.main_hand.ilevel)
  const average = levels.reduce((sum, level) => sum + level, 0) / (levels.length || 1)
  return Math.round(average * 10) / 10
}

export const parseQuickSimResult = (json: unknown): QuickSimResult => {
  const report = Json2.parse(json)
  const player = report.sim.players[0]!
  const { fight_length, dps, timeline_dmg } = player.collected_data
  const fightLength = fight_length.mean

  const abilities: Ability[] = player.stats
    .filter((stat) => stat.type === 'damage' && stat.compound_amount > 0)
    .map((stat) => {
      const abilityDps = stat.compound_amount / fightLength
      return {
        name: stat.name,
        label: stat.spell_name ?? stat.name,
        school: stat.school ?? '',
        dps: abilityDps,
        share: abilityDps / dps.mean,
      }
    })
    .sort((a, b) => b.dps - a.dps)

  // Pets and other actors are not in the player's stats; show them as one row.
  const otherDps = dps.mean - abilities.reduce((sum, ability) => sum + ability.dps, 0)
  if (otherDps / dps.mean > OTHER_MIN_SHARE) {
    abilities.push({ name: 'other', label: 'Other (pets, procs)', school: '', dps: otherDps, share: otherDps / dps.mean })
  }

  return {
    player: {
      name: player.name,
      spec: player.specialization,
      race: player.race,
      level: player.level,
      itemLevel: averageItemLevel(player.gear),
    },
    dps: dps.mean,
    dpsError: dps.mean_std_dev * CONFIDENCE,
    fightLength,
    iterations: report.sim.options.iterations,
    abilities,
    buffs: player.buffs
      .filter((buff) => buff.uptime > 0)
      .sort((a, b) => b.uptime - a.uptime)
      .slice(0, MAX_BUFFS)
      .map((buff) => ({ name: buff.name, label: buff.spell_name ?? buff.name, uptime: buff.uptime })),
    timeline: timeline_dmg.data.map(Math.round),
    simc: { version: report.version, gitRevision: report.git_revision },
  }
}
