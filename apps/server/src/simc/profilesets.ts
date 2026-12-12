import { z } from 'zod'
import { CONFIDENCE } from './result.ts'

// One thread per profileset, many at once. About twice as fast for many
// short profilesets; few long ones are faster one by one on every thread.
export const PARALLEL_PROFILESETS = 'profileset_work_threads=1'

const Json2 = z.object({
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

export type SimDps = { dps: number; dpsError: number }

// The baseline player and each profileset, by name.
export const readProfilesets = (json: unknown): { baseline: SimDps; sets: (SimDps & { name: string })[] } => {
  const { players, profilesets } = Json2.parse(json).sim
  const { dps } = players[0]!.collected_data
  return {
    baseline: { dps: dps.mean, dpsError: dps.mean_std_dev * CONFIDENCE },
    sets: profilesets.results.map(({ name, mean, mean_error }) => ({ name, dps: mean, dpsError: mean_error })),
  }
}
