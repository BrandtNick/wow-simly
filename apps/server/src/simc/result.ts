import { z } from 'zod'
import type {
  Ability,
  BuffUptime,
  CharacterStats,
  OpenerStep,
  Proc,
  QuickSimResult,
  Resource,
  SimDetails,
} from 'shared'

// The subset of simc's json2 report that we use. Detail sections are optional
// and best effort (.catch): one that changes shape in a new simc build is left
// out instead of failing the sim.

const Mean = z.object({ mean: z.number() })
const Results = z.record(z.string(), z.object({ count: Mean })).nullish()

type StatJson = {
  id?: number
  name: string
  spell_name?: string
  school?: string
  type: string
  compound_amount: number
  num_executes?: { mean: number }
  direct_results?: Record<string, { count: { mean: number } }> | null
  tick_results?: Record<string, { count: { mean: number } }> | null
  children?: StatJson[]
}

const Stat: z.ZodType<StatJson> = z.lazy(() =>
  z.object({
    id: z.number().optional(),
    name: z.string(),
    spell_name: z.string().optional(),
    school: z.string().optional(),
    type: z.string(),
    compound_amount: z.number(),
    num_executes: Mean.optional(),
    direct_results: Results,
    tick_results: Results,
    children: z.array(Stat).optional(),
  }),
)

const Buff = z.object({
  name: z.string(),
  spell: z.number().optional(),
  spell_name: z.string().optional(),
  uptime: z.number(),
  start_count: z.number().optional(),
  refresh_count: z.number().optional(),
  interval: z.number().optional(),
})

const Json2 = z.object({
  version: z.string(),
  git_revision: z.string(),
  sim: z.object({
    options: z.object({
      iterations: z.number(),
      fight_style: z.string().optional(),
      desired_targets: z.number().optional(),
      max_time: z.number().optional(),
      target_error: z.number().optional(),
      // Also holds PTR data and plain fields such as version_used.
      dbc: z.looseObject({ Live: z.object({ wow_version: z.string() }).optional() }).optional().catch(undefined),
    }),
    statistics: z
      .object({ elapsed_time_seconds: z.number(), total_events_processed: z.number() })
      .optional()
      .catch(undefined),
    players: z
      .array(
        z.object({
          name: z.string(),
          race: z.string(),
          level: z.number(),
          specialization: z.string(),
          collected_data: z.object({
            fight_length: Mean,
            dps: z.object({
              mean: z.number(),
              mean_std_dev: z.number(),
              min: z.number().optional(),
              median: z.number().optional(),
              max: z.number().optional(),
              std_dev: z.number().optional(),
            }),
            timeline_dmg: z.object({ data: z.array(z.number()) }),
            resource_timelines: z.record(z.string(), z.object({ data: z.array(z.number()) })).optional().catch(undefined),
            buffed_stats: z
              .object({
                attribute: z.record(z.string(), z.number()),
                stats: z.record(z.string(), z.number()),
              })
              .optional()
              .catch(undefined),
            action_sequence: z
              // Steps are casts, or waits when nothing was ready: { time, wait }.
              .array(
                z.object({
                  time: z.number(),
                  id: z.number().optional(),
                  name: z.string().optional(),
                  spell_name: z.string().optional(),
                  wait: z.number().optional(),
                  // Resources right after the cast, e.g. { fury: 32 }, and their caps.
                  resources: z.record(z.string(), z.number()).optional(),
                  resources_max: z.record(z.string(), z.number()).optional(),
                }),
              )
              .optional()
              .catch(undefined),
          }),
          stats: z.array(Stat).default([]),
          // Pet name -> the pet's abilities, in the same format as the player's.
          stats_pets: z.record(z.string(), z.array(Stat)).catch({}),
          buffs: z.array(Buff).default([]),
          procs: z.array(z.object({ name: z.string(), count: z.number(), interval: z.number() })).catch([]),
          gains: z.array(z.looseObject({ name: z.string() })).catch([]),
          gear: z.record(z.string(), z.object({ ilevel: z.number() })).default({}),
        }),
      )
      .min(1),
  }),
})

type Player = z.infer<typeof Json2>['sim']['players'][number]

// simc reports a 95% confidence interval as 1.96 standard errors.
const CONFIDENCE = 1.96
const OTHER_MIN_SHARE = 0.005
const MAX_BUFFS = 30
const OPENER_SECONDS = 20
const PRIMARY = ['strength', 'agility', 'intellect']
// json2 slot names that differ from the /simc export's.
const exportSlots: Record<string, string> = { shoulders: 'shoulder', wrists: 'wrist' }

// WoW counts a two-hander twice when there is no off hand.
const averageItemLevel = (gear: Record<string, { ilevel: number }>): number => {
  const levels = Object.entries(gear)
    .filter(([slot]) => slot !== 'shirt' && slot !== 'tabard')
    .map(([, item]) => item.ilevel)
  if (gear.main_hand && !gear.off_hand) levels.push(gear.main_hand.ilevel)
  const average = levels.reduce((sum, level) => sum + level, 0) / (levels.length || 1)
  return Math.round(average * 10) / 10
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

// Hits and crits per fight, of a stat and everything below it. Misses do not count.
const countHits = (stat: StatJson): { hits: number; crits: number } => {
  const results = [stat.direct_results, stat.tick_results].flatMap((kinds) =>
    Object.entries(kinds ?? {}).filter(([kind]) => !/miss|dodge|parry/.test(kind)),
  )
  const own = {
    hits: sum(results.map(([, result]) => result.count.mean)),
    crits: sum(results.filter(([kind]) => kind.includes('crit')).map(([, result]) => result.count.mean)),
  }
  const below = (stat.children ?? []).map(countHits)
  return { hits: own.hits + sum(below.map((c) => c.hits)), crits: own.crits + sum(below.map((c) => c.crits)) }
}

const isDamage = (stat: StatJson) => stat.type === 'damage' && stat.compound_amount > 0

const toAbility = (stat: StatJson, fightLength: number, playerDps: number): Ability => {
  const dps = stat.compound_amount / fightLength
  const label = stat.spell_name || stat.name
  const { hits, crits } = countHits(stat)
  const children = (stat.children ?? [])
    .filter(isDamage)
    .map((child) => toAbility(child, fightLength, playerDps))
    .sort((a, b) => b.dps - a.dps)
  // A lone child with the same name is the spell's own damage, not worth a row.
  const shown = children.length === 1 && children[0]!.label === label ? [] : children
  return {
    name: stat.name,
    label,
    school: stat.school ?? '',
    dps,
    share: dps / playerDps,
    spellId: stat.id || undefined, // simc uses 0 for auto attacks
    casts: stat.num_executes?.mean ?? 0,
    hits,
    critRate: hits > 0 ? crits / hits : 0,
    averageHit: hits > 0 ? stat.compound_amount / hits : 0,
    children: shown,
  }
}

const toBuffs = (buffs: Player['buffs']): BuffUptime[] =>
  buffs
    .filter((buff) => buff.uptime > 0)
    .sort((a, b) => b.uptime - a.uptime)
    .slice(0, MAX_BUFFS)
    .map((buff) => ({
      name: buff.name,
      label: buff.spell_name || buff.name,
      uptime: buff.uptime,
      spellId: buff.spell || undefined,
      starts: buff.start_count,
      refreshes: buff.refresh_count,
      interval: buff.interval,
    }))

// Gains are objects keyed by resource: { name, fury: { actual, overflow } }.
const GainAmounts = z.object({ actual: z.number(), overflow: z.number() })

const toResources = (player: Player): Resource[] =>
  Object.entries(player.collected_data.resource_timelines ?? {})
    .filter(([name]) => name !== 'health')
    .map(([name, { data }]) => {
      const gains = player.gains
        .flatMap((gain) => {
          const amounts = GainAmounts.safeParse(gain[name])
          return amounts.success ? [{ source: gain.name, amount: amounts.data.actual, overflow: amounts.data.overflow }] : []
        })
        .sort((a, b) => b.amount - a.amount)
      const gained = sum(gains.map((gain) => gain.amount + gain.overflow))
      return {
        name,
        timeline: data.map((value) => Math.round(value * 10) / 10),
        gains,
        overflow: gained > 0 ? sum(gains.map((gain) => gain.overflow)) / gained : 0,
      }
    })

const toStats = ({ attribute, stats }: { attribute: Record<string, number>; stats: Record<string, number> }): CharacterStats => {
  const primary = PRIMARY.map((name) => ({ name, value: attribute[name] ?? 0 })).sort((a, b) => b.value - a.value)[0]!
  const crit = Math.max(stats.spell_crit ?? 0, stats.attack_crit ?? 0)
  // simc stores haste as a speed multiplier: 1 / (1 + haste).
  const haste = 1 / Math.min(stats.spell_haste ?? 1, stats.attack_haste ?? 1) - 1
  return {
    primary,
    secondary: [
      { name: 'crit', rating: stats.crit_rating ?? 0, percent: crit },
      { name: 'haste', rating: stats.haste_rating ?? 0, percent: haste },
      { name: 'mastery', rating: stats.mastery_rating ?? 0, percent: stats.mastery_value ?? 0 },
      { name: 'versatility', rating: stats.versatility_rating ?? 0, percent: stats.damage_versatility ?? 0 },
    ],
  }
}

type SequenceStep = {
  time: number
  id?: number
  name?: string
  spell_name?: string
  wait?: number
  resources?: Record<string, number>
  resources_max?: Record<string, number>
}

// The resource a rotation spends: rage, fury, focus and the like before mana, which hybrids also have.
const mainResource = (resources: Record<string, number> = {}) =>
  Object.keys(resources).find((name) => name !== 'mana' && name !== 'health') ??
  Object.keys(resources).find((name) => name === 'mana')

const toOpener = (sequence: SequenceStep[]): OpenerStep[] =>
  sequence
    .filter((step) => step.time <= OPENER_SECONDS)
    .map(({ time, id, name, spell_name, wait, resources, resources_max }) => {
      if (!name) return { time, name: 'wait', label: `Wait ${(wait ?? 0).toFixed(1)} s` }
      const resource = mainResource(resources)
      return {
        time,
        name,
        label: spell_name || name,
        ...(id ? { spellId: id } : {}),
        ...(resource && resources ? { resource: { name: resource, value: resources[resource]!, max: resources_max?.[resource] ?? 0 } } : {}),
      }
    })

const toDetails = (report: z.infer<typeof Json2>): SimDetails | undefined => {
  const { options, statistics } = report.sim
  if (!statistics || !options.fight_style) return undefined
  return {
    fightStyle: options.fight_style,
    targets: options.desired_targets ?? 1,
    maxTime: options.max_time ?? 0,
    targetError: options.target_error ?? 0,
    gameVersion: options.dbc?.Live?.wow_version ?? '',
    elapsedSeconds: statistics.elapsed_time_seconds,
    events: statistics.total_events_processed,
  }
}

export const parseQuickSimResult = (json: unknown): QuickSimResult => {
  const parsed = Json2.safeParse(json)
  if (!parsed.success) throw new Error(`Could not read the SimC report:\n${z.prettifyError(parsed.error)}`)
  const report = parsed.data
  const player = report.sim.players[0]!
  const { fight_length, dps, timeline_dmg, buffed_stats, action_sequence } = player.collected_data
  const fightLength = fight_length.mean

  const abilities = player.stats
    .filter(isDamage)
    .map((stat) => toAbility(stat, fightLength, dps.mean))
    .sort((a, b) => b.dps - a.dps)

  // Each pet as one row, its abilities as the row's parts.
  const pets = Object.entries(player.stats_pets ?? {}).flatMap(([name, stats]): Ability[] => {
    const parts = stats.filter(isDamage).map((stat) => toAbility(stat, fightLength, dps.mean))
    const petDps = sum(parts.map((part) => part.dps))
    if (petDps <= 0) return []
    return [{ name: `pet:${name}`, label: name, school: '', dps: petDps, share: petDps / dps.mean, pet: true, children: parts.sort((a, b) => b.dps - a.dps) }]
  })
  abilities.push(...pets)
  abilities.sort((a, b) => b.dps - a.dps)

  // Anything left (other actors, rounding) as one row.
  const otherDps = dps.mean - sum(abilities.map((ability) => ability.dps))
  if (otherDps / dps.mean > OTHER_MIN_SHARE) {
    abilities.push({ name: 'other', label: 'Other', school: '', dps: otherDps, share: otherDps / dps.mean })
  }

  const { min, median, max, std_dev } = dps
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
    buffs: toBuffs(player.buffs),
    timeline: timeline_dmg.data.map(Math.round),
    simc: { version: report.version, gitRevision: report.git_revision },
    spread:
      min !== undefined && median !== undefined && max !== undefined && std_dev !== undefined
        ? { min, median, max, stdDev: std_dev }
        : undefined,
    procs: player.procs.sort((a, b) => b.count - a.count) satisfies Proc[],
    resources: toResources(player),
    stats: buffed_stats && toStats(buffed_stats),
    opener: action_sequence && toOpener(action_sequence),
    details: toDetails(report),
    gear: Object.fromEntries(Object.entries(player.gear).map(([slot, item]) => [exportSlots[slot] ?? slot, item.ilevel])),
  }
}
