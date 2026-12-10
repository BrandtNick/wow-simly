import { z } from 'zod'
import { comboChanges, type Combo } from 'shared/gear'
import type { TopGearCombo } from 'shared'

// The profileset for combos[i] is named "c<i>". Combos with no changes are
// the equipped gear, which simc already sims as the baseline player.
export const profilesetLines = (combos: Combo[]): string[] =>
  combos.flatMap((combo, i) =>
    comboChanges(combo).map(({ slot, item }) => `profileset."c${i}"+=${slot}=${item.item}`),
  )

// One thread per profileset, many at once. About twice as fast for many
// short profilesets; few long ones are faster one by one on every thread.
export const PARALLEL_PROFILESETS = 'profileset_work_threads=1'

export const profilesetCount = (combos: Combo[]) => combos.filter((combo) => comboChanges(combo).length > 0).length

const Profilesets = z.object({
  sim: z.object({
    players: z
      .array(z.object({ collected_data: z.object({ dps: z.object({ mean: z.number(), mean_std_dev: z.number() }) }) }))
      .min(1),
    profilesets: z
      .object({ results: z.array(z.object({ name: z.string(), mean: z.number(), mean_error: z.number() })) })
      .default({ results: [] }),
  }),
})

// simc reports a 95% confidence interval as 1.96 standard errors.
const CONFIDENCE = 1.96

export type Ranked = { combo: Combo; dps: number; dpsError: number }

// Baseline plus every profileset, best first.
export const rankCombos = (json: unknown, combos: Combo[]): Ranked[] => {
  const { players, profilesets } = Profilesets.parse(json).sim
  const { dps } = players[0]!.collected_data
  const baseline: Ranked = { combo: [], dps: dps.mean, dpsError: dps.mean_std_dev * CONFIDENCE }
  const sets = profilesets.results.flatMap(({ name, mean, mean_error }): Ranked[] => {
    const combo = combos[Number(name.slice(1))]
    return combo ? [{ combo, dps: mean, dpsError: mean_error }] : []
  })
  return [baseline, ...sets].sort((a, b) => b.dps - a.dps)
}

export const toTopGearCombo = ({ combo, dps, dpsError }: Ranked): TopGearCombo => ({
  dps,
  dpsError,
  changes: comboChanges(combo).map(({ slot, item }) => ({ slot, key: item.key })),
})
