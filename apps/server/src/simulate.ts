import type { QuickSimResult } from 'shared'
import { buildCombos, type Combo } from 'shared/gear'
import type { JobDoc } from './jobs.ts'
import { buildProfile } from './simc/profile.ts'
import { dropProfilesetLines, parseDroptimizer } from './simc/droptimizer.ts'
import { PARALLEL_PROFILESETS } from './simc/profilesets.ts'
import { profilesetCount, profilesetLines, rankCombos, toTopGearCombo } from './simc/topgear.ts'
import { parseStatWeights, statWeightLines } from './simc/statweights.ts'
import { parseQuickSimResult } from './simc/result.ts'

export type Stage = {
  label?: string // shown before simc's own stage, e.g. "Screening"
  from?: number // share of the job's progress bar this run covers
  to?: number
  profilesets?: number
  parallel?: boolean // profilesets run many at once (see topgear.ts)
  html?: boolean // write the HTML report (only for the final run)
}

// Runs simc on a profile and returns its json2 report.
export type Sim = (profile: string, stage: Stage) => Promise<unknown>

// Top Gear: every combination at low precision, then the best at the chosen one.
const FINALISTS = 10
const SCREENING_TARGET_ERROR = 1
const SCREENING_SHARE = 60

const topGear = async ({ character, options, items }: JobDoc, sim: Sim) => {
  const combos = buildCombos(character.items, new Set(items))
  const run = (list: Combo[], targetError: number, stage: Stage) => {
    const lines = [...(stage.parallel ? [PARALLEL_PROFILESETS] : []), ...profilesetLines(list)]
    return sim(buildProfile(character, { ...options, targetError }, lines), { ...stage, profilesets: profilesetCount(list) })
  }

  const screen = combos.length > FINALISTS + 1
  const finalists = screen
    ? rankCombos(await run(combos, SCREENING_TARGET_ERROR, { label: 'Screening', to: SCREENING_SHARE, parallel: true }), combos)
        .slice(0, FINALISTS)
        .map(({ combo }) => combo)
    : combos
  const json = await run(finalists, options.targetError, {
    label: screen ? 'Finalists' : undefined,
    from: screen ? SCREENING_SHARE : 0,
    html: true,
  })
  return { json, topGear: { combos: rankCombos(json, finalists).map(toTopGearCombo), tried: combos.length } }
}

// Droptimizer: every fitting drop at the chosen precision, in one run.
const droptimizer = async ({ character, options, drops }: JobDoc, sim: Sim) => {
  if (!drops) throw new Error('Droptimizer job has no drops to try')
  const lines = [PARALLEL_PROFILESETS, ...dropProfilesetLines(drops)]
  const json = await sim(buildProfile(character, options, lines), {
    profilesets: drops.candidates.length,
    parallel: true,
    html: true,
  })
  return { json, droptimizer: parseDroptimizer(json, drops) }
}

const simulateType = async (job: JobDoc, sim: Sim) => {
  const { type, character, options } = job
  if (type === 'topgear') return topGear(job, sim)
  if (type === 'droptimizer') return droptimizer(job, sim)
  if (type === 'statweights') {
    const json = await sim(buildProfile(character, options, statWeightLines(character)), { html: true })
    return { json, statWeights: parseStatWeights(json, character) }
  }
  return { json: await sim(buildProfile(character, options), { html: true }) }
}

export const simulate = async (job: JobDoc, sim: Sim): Promise<QuickSimResult> => {
  const { json, ...extra } = await simulateType(job, sim)
  return { ...parseQuickSimResult(json), ...extra }
}
