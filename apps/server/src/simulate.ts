import type { Catalog, QuickSimResult } from 'shared'
import { buildCombos, defaultTopGearSetup } from 'shared/gear'
import type { JobDoc } from './jobs.ts'
import { advancedProfile, buildProfile } from './simc/profile.ts'
import { dropProfilesetLines, parseDroptimizer } from './simc/droptimizer.ts'
import { PARALLEL_PROFILESETS } from './simc/profilesets.ts'
import { entries, profilesetCount, profilesetLines, rankEntries, toTopGearCombo, uniqueEntries, type Entry } from './simc/topgear.ts'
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

// Runs each profile for one iteration; true where simc did not fail.
export type CheckAll = (profiles: string[]) => Promise<boolean[]>

export type Simc = { sim: Sim; checkAll: CheckAll }

// Top Gear: every combination at low precision, then the best at the chosen one.
const FINALISTS = 10
const SCREENING_TARGET_ERROR = 1
const SCREENING_SHARE = 60

const topGear = async ({ character, options, items, topGear: setup = defaultTopGearSetup }: JobDoc, { sim }: Simc, catalog: Catalog) => {
  const context = { setup, equipped: character.items.filter((item) => item.source === 'equipped'), catalog }
  const list = uniqueEntries(entries(buildCombos(character.items, new Set(items)), setup), context)
  const run = (chosen: Entry[], targetError: number, stage: Stage) => {
    const lines = [...(stage.parallel ? [PARALLEL_PROFILESETS] : []), ...profilesetLines(chosen, context)]
    return sim(buildProfile(character, { ...options, targetError }, lines), {
      ...stage,
      profilesets: profilesetCount(chosen, context),
    })
  }

  const screen = list.length > FINALISTS + 1
  const finalists = screen
    ? rankEntries(await run(list, SCREENING_TARGET_ERROR, { label: 'Screening', to: SCREENING_SHARE, parallel: true }), list)
        .slice(0, FINALISTS)
        .map(({ entry }) => entry)
    : list
  const json = await run(finalists, options.targetError, {
    label: screen ? 'Finalists' : undefined,
    from: screen ? SCREENING_SHARE : 0,
    html: true,
  })
  const ranked = rankEntries(json, finalists).map((entry) => toTopGearCombo(entry, catalog, setup.minItemLevel))
  return { json, topGear: { combos: ranked, tried: list.length } }
}

// Droptimizer: every fitting drop at the chosen precision, in one run.
// Items newer than the simc build can crash it, which would end the whole
// run, so each item is tried alone first and the ones that crash are left out.
const droptimizer = async ({ character, options, drops }: JobDoc, { sim, checkAll }: Simc) => {
  if (!drops) throw new Error('Droptimizer job has no drops to try')
  const items = drops.candidates.filter((drop, i, all) => all.findIndex((other) => other.itemId === drop.itemId) === i)
  const ok = await checkAll(
    items.map((drop) => buildProfile(character, options, dropProfilesetLines({ ...drops, candidates: [drop] }))),
  )
  const crashed = items.filter((_, i) => !ok[i])
  const runnable = { ...drops, candidates: drops.candidates.filter((drop) => !crashed.some((bad) => bad.itemId === drop.itemId)) }

  const lines = [PARALLEL_PROFILESETS, ...dropProfilesetLines(runnable)]
  const json = await sim(buildProfile(character, options, lines), {
    profilesets: runnable.candidates.length,
    parallel: true,
    html: true,
  })
  return { json, droptimizer: { ...parseDroptimizer(json, runnable), skipped: crashed.map((drop) => drop.name) } }
}

const simulateType = async (job: JobDoc, simc: Simc, catalog: Catalog) => {
  const { type, character, options } = job
  const { sim } = simc
  if (type === 'topgear') return topGear(job, simc, catalog)
  if (type === 'droptimizer') return droptimizer(job, simc)
  if (type === 'advanced') return { json: await sim(advancedProfile(job.input ?? '', options), { html: true }) }
  if (type === 'statweights') {
    const json = await sim(buildProfile(character, options, statWeightLines(character)), { html: true })
    return { json, statWeights: parseStatWeights(json, character) }
  }
  return { json: await sim(buildProfile(character, options), { html: true }) }
}

// catalog: gem and enchant names for Top Gear's results.
export const simulate = async (job: JobDoc, simc: Simc, catalog: Catalog): Promise<QuickSimResult> => {
  const { json, ...extra } = await simulateType(job, simc, catalog)
  return { ...parseQuickSimResult(json), ...extra }
}
