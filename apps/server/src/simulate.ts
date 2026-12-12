import type { Catalog, GearItem, QuickSimResult } from 'shared'
import { buildCombos, countTopGear, defaultTopGearSetup, itemId, maxCombos } from 'shared/gear'
import type { JobDoc } from './jobs.ts'
import { advancedProfile, buildProfile } from './simc/profile.ts'
import { dropProfilesetLines, parseDroptimizer } from './simc/droptimizer.ts'
import { PARALLEL_PROFILESETS } from './simc/profilesets.ts'
import {
  combine,
  entries,
  pickSurvivors,
  profilesetCount,
  profilesetLines,
  rankEntries,
  singleChecks,
  smartDimensions,
  toTopGearCombo,
  uniqueEntries,
  type Choice,
  type Entry,
  type TopGearContext,
} from './simc/topgear.ts'
import { parseStatWeights, statWeightLines } from './simc/statweights.ts'
import { parseQuickSimResult } from './simc/result.ts'

export type Stage = {
  label?: string // shown before simc's own stage, e.g. "Screening"
  from?: number // share of the job's progress bar this run covers
  to?: number
  profilesets?: number
  parallel?: boolean // profilesets run many at once (see profilesets.ts)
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
// Smart Top Gear, above maxCombos: each change alone first, at tighter precision
// because single gains are small, then combinations of the best within a budget.
const SINGLE_TARGET_ERROR = 0.5
const SINGLES_SHARE = 25
const SMART_BUDGET = 300
const SMART_TOLERANCE = 0.005 // share of DPS a change may lose alone and still be combined

// Sims the entries as profilesets at a target error.
type RunEntries = (chosen: Entry[], targetError: number, stage: Stage) => Promise<unknown>

// Set pieces are combined whatever they do alone: their bonus may need another piece.
const isSetPiece = (catalog: Catalog, className: string) => {
  const tierIds = new Set(Object.values(catalog.tier[className] ?? {}).map((piece) => piece.id))
  return (choice: Choice) => choice.combo.some(({ item }) => item.derived === 'Catalyst' || tierIds.has(Number(itemId(item))))
}

// Smart Top Gear: each change alone first, then the best of them combined within a budget.
const smartEntries = async (items: GearItem[], className: string, selected: Set<string>, context: TopGearContext, run: RunEntries) => {
  const dimensions = smartDimensions(items, selected, context.setup)
  const singles = singleChecks(dimensions)
  const checked = uniqueEntries(singles.map(({ entry }) => entry), context)
  const ranked = rankEntries(await run(checked, SINGLE_TARGET_ERROR, { label: 'Single checks', to: SINGLES_SHARE, parallel: true }), checked)
  const baseline = ranked.find((entry) => entry.baseline)!.dps
  const dps = new Map(ranked.map((entry) => [entry.entry, entry.dps]))
  const scored = singles.flatMap((single) => {
    const value = dps.get(single.entry)
    return value === undefined ? [] : [{ ...single, gain: value - baseline }]
  })
  const rules = { budget: SMART_BUDGET, tolerance: baseline * SMART_TOLERANCE, keep: isSetPiece(context.catalog, className) }
  const list = uniqueEntries(combine(pickSurvivors(dimensions, scored, rules)), context)
  return { list, smart: { singles: checked.length, combined: list.length } }
}

// Every entry at low precision; the best few go on to the finalists.
const screenEntries = async (list: Entry[], run: RunEntries, from: number) => {
  const json = await run(list, SCREENING_TARGET_ERROR, { label: 'Screening', from, to: SCREENING_SHARE, parallel: true })
  return rankEntries(json, list)
    .slice(0, FINALISTS)
    .map(({ entry }) => entry)
}

const topGear = async ({ character, options, items, topGear: setup = defaultTopGearSetup }: JobDoc, { sim }: Simc, catalog: Catalog) => {
  const selected = new Set(items)
  const context: TopGearContext = { setup, equipped: character.items.filter((item) => item.source === 'equipped'), catalog }
  const run: RunEntries = (chosen, targetError, stage) => {
    const lines = [...(stage.parallel ? [PARALLEL_PROFILESETS] : []), ...profilesetLines(chosen, context)]
    return sim(buildProfile(character, { ...options, targetError }, lines), { ...stage, profilesets: profilesetCount(chosen, context) })
  }

  const total = countTopGear(character.items, selected, setup)
  const isSmart = total > maxCombos
  const { list, smart } = isSmart
    ? await smartEntries(character.items, character.className, selected, context, run)
    : { list: uniqueEntries(entries(buildCombos(character.items, selected), setup), context), smart: undefined }
  const start = isSmart ? SINGLES_SHARE : 0
  // A short list goes straight to the finalists.
  const screened = list.length > FINALISTS + 1
  const finalists = screened ? await screenEntries(list, run, start) : list
  const json = await run(finalists, options.targetError, {
    label: screened || isSmart ? 'Finalists' : undefined,
    from: screened ? SCREENING_SHARE : start,
    html: true,
  })
  const ranked = rankEntries(json, finalists).map((entry) => toTopGearCombo(entry, catalog, setup.minItemLevel))
  return { json, topGear: { combos: ranked, tried: isSmart ? total : list.length, smart } }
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
