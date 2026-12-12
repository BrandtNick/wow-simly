import { z } from 'zod'
import {
  consumableKinds,
  defaultSimOptions,
  difficulties,
  enchantSlots,
  fightStyles,
  jobTypes,
  primaryStats,
  regions,
  type ConsumableKind,
  type Difficulty,
  type EnchantSlot,
  type JobType,
} from './options.ts'

import type { GearItem, TopGearSetup } from './gear.ts'

export * from './options.ts'
export type { GearItem, ItemSource } from './gear.ts'

export const SimOptions = z.object({
  fightStyle: z.enum(fightStyles).default(defaultSimOptions.fightStyle),
  maxTime: z.number().int().min(30).max(900).default(defaultSimOptions.maxTime),
  targets: z.number().int().min(1).max(20).default(defaultSimOptions.targets),
  targetError: z.number().min(0.05).max(2).default(defaultSimOptions.targetError),
  // Consumable kind -> simc token from the catalog; a kind left out uses simc's default.
  consumables: z.partialRecord(z.enum(consumableKinds), z.string().regex(/^[a-z0-9_]{1,64}$/)).optional(),
})
export type SimOptions = z.infer<typeof SimOptions>

export const SimcText = z.string().trim().min(1, 'Paste your /simc export').max(100_000)

export const ParseBody = z.object({ text: SimcText })

export const CreateJobBody = z.object({
  type: z.enum(jobTypes),
  text: SimcText,
  options: SimOptions,
  // Top Gear: keys of the bag and vault items to try (equipped items are always in).
  items: z.array(z.string().max(32)).max(300).default([]),
  // Droptimizer: which raid or dungeon, and on which difficulty.
  drops: z.object({ instanceId: z.number().int().positive(), difficulty: z.enum(difficulties) }).optional(),
  // Top Gear: enchants and gems to copy or try, and a minimum item level (shared/gear.ts).
  topGear: z
    .object({
      copyEnchants: z.boolean(),
      copyGems: z.boolean(),
      gems: z.array(z.number().int().positive()).max(20),
      epicGems: z.array(z.number().int().positive()).max(8),
      enchants: z.partialRecord(z.enum(enchantSlots), z.array(z.number().int().positive()).max(12)),
      minItemLevel: z.number().int().min(1).max(1000).optional(),
      upgrades: z.record(z.string().max(48), z.number().int().min(1).max(8)).optional(),
      addSockets: z.array(z.string().max(48)).max(40).optional(),
      catalyst: z.array(z.string().max(48)).max(20).optional(),
    })
    .optional(),
})
// What clients send; defaults fill in the rest on the server.
export type CreateJobBody = z.input<typeof CreateJobBody>

const itemLevel = z.number().int().min(1).max(1000)

export const ItemLevels = z.object({
  lfr: itemLevel,
  normal: itemLevel,
  heroic: itemLevel,
  mythic: itemLevel,
  mythicPlus: itemLevel,
  vault: itemLevel,
})
export type ItemLevels = z.infer<typeof ItemLevels>

export const SettingsBody = z.object({ itemLevels: ItemLevels })

export const SessionBody = z.object({ token: z.string().min(1, 'Enter the access token').max(200) })
export type SessionBody = z.infer<typeof SessionBody>

// required: the server has an ACCESS_TOKEN. authorized: this browser may use the API.
export type Session = { required: boolean; authorized: boolean }

export const ImportBody = z.object({
  region: z.enum(regions),
  realm: z.string().trim().min(1, 'Enter a realm').max(64),
  name: z
    .string()
    .trim()
    .regex(/^\p{L}{2,12}$/u, 'Character names are 2 to 12 letters'),
})
export type ImportBody = z.infer<typeof ImportBody>

// render: a full-body image URL from Blizzard, or null when there is none.
export type CharacterMedia = { render: string | null }

// text: the character as a /simc export, ready for the paste box.
export type ImportResult = { text: string }

// saved: false until someone confirms the defaults on the Settings page.
export type Settings = { itemLevels: ItemLevels; saved: boolean }

export type Character = {
  className: string
  name: string
  spec: string
  level: number
  race: string
  // Allowlisted non-gear lines (key -> value), e.g. talents, region, server.
  fields: Record<string, string>
  // Slot -> item string, e.g. "head" -> ",id=271456,bonus_id=12854".
  gear: Record<string, string>
  // Equipped, bag and vault items with names, for Top Gear.
  items: GearItem[]
}

export type ParseResult = { character: Character; warnings: string[] }

// Detail fields are optional: results stored before they existed lack them.
export type Ability = {
  name: string
  label: string
  school: string
  dps: number
  share: number // of the player's DPS
  spellId?: number // for the Wowhead icon and tooltip; absent for auto attacks
  casts?: number // per fight
  hits?: number // per fight, direct hits and ticks of this ability and its children
  critRate?: number // 0-1, of hits
  averageHit?: number
  children?: Ability[] // e.g. the damage part of a spell, or a spell it triggers
  pet?: boolean // a pet or summon: its row sums its own abilities
}
export type BuffUptime = {
  name: string
  label: string
  uptime: number // percent of the fight
  spellId?: number
  starts?: number // per fight
  refreshes?: number // per fight
  interval?: number // seconds between starts
}
export type Proc = { name: string; count: number; interval: number }
export type ResourceGain = { source: string; amount: number; overflow: number }
export type Resource = {
  name: string // e.g. "fury"
  timeline: number[] // average amount per second
  gains: ResourceGain[] // per fight, largest first
  overflow: number // share of gains lost to the cap, 0-1
}
export type CharacterStat = { name: string; rating: number; percent: number }
export type CharacterStats = {
  primary: { name: string; value: number }
  secondary: CharacterStat[] // crit, haste, mastery, versatility
}
// resource: the main resource right after the cast (max 0 when unknown).
export type OpenerStep = {
  time: number
  name: string
  label: string
  spellId?: number
  resource?: { name: string; value: number; max: number }
}
export type DpsSpread = { min: number; median: number; max: number; stdDev: number }
export type SimDetails = {
  fightStyle: string
  targets: number
  maxTime: number
  targetError: number
  gameVersion: string // game data build simc used, e.g. "12.1.7.71371"
  elapsedSeconds: number
  events: number
}

export type Stat = 'Strength' | 'Agility' | 'Intellect' | 'Crit' | 'Haste' | 'Mastery' | 'Versatility'

// value: DPS per point of the stat. normalized: relative to the primary stat (= 1).
export type StatWeight = { stat: Stat; value: number; normalized: number }

export type StatWeights = { weights: StatWeight[]; pawn: string }

// changes: slot and item key for each item that differs from the equipped gear.
// extras: the gems and enchants this combination tried, e.g. "Rings: Thalassian Haste".
export type TopGearCombo = { dps: number; dpsError: number; changes: { slot: string; key: string }[]; extras?: string[] }

export type TopGear = {
  combos: TopGearCombo[] // finalists, best first; changes = [] is the equipped gear
  tried: number // combinations possible
  smart?: { singles: number; combined: number } // Smart Top Gear: changes checked alone, combinations simmed
}

export type QuickSimResult = {
  player: { name: string; spec: string; race: string; level: number; itemLevel: number }
  dps: number
  dpsError: number
  fightLength: number
  iterations: number
  abilities: Ability[]
  buffs: BuffUptime[]
  timeline: number[]
  simc: { version: string; gitRevision: string }
  spread?: DpsSpread
  procs?: Proc[]
  resources?: Resource[]
  stats?: CharacterStats
  opener?: OpenerStep[]
  details?: SimDetails
  gear?: Record<string, number> // item level per slot, slots named as in the /simc export
  statWeights?: StatWeights
  topGear?: TopGear
  droptimizer?: Droptimizer
}

export type PrimaryStat = (typeof primaryStats)[number]
export type ArmorType = 'cloth' | 'leather' | 'mail' | 'plate'

// A boss drop, normalized from the Blizzard API by the server's game data sync.
export type DropItem = {
  id: number
  name: string
  inventoryType: string // Blizzard's, e.g. "HEAD", "FINGER", "TWOHWEAPON"
  armor?: ArmorType // armor slots only
  primary: PrimaryStat[] // empty when it has none (jewelry, many trinkets)
}

export type Encounter = { id: number; name: string; items: DropItem[] }
export type InstanceKind = 'raid' | 'dungeon'
export type Instance = { id: number; name: string; kind: InstanceKind; encounters: Encounter[] }
export type InstanceSummary = Omit<Instance, 'encounters'>

// One drop to try in one slot; twoHand also empties the off hand.
export type DropCandidate = { itemId: number; name: string; encounter: string; slot: string; twoHand: boolean }

export type DroptimizerRequest = {
  instance: string
  difficulty: Difficulty
  itemLevel: number
  candidates: DropCandidate[]
}

export type DropResult = Omit<DropCandidate, 'twoHand'> & { dps: number; dpsError: number }

// drops: best first. skipped: names of drops simc crashed on (see simulate.ts).
export type Droptimizer = Omit<DroptimizerRequest, 'candidates'> & { drops: DropResult[]; skipped: string[] }

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'

export type Job = {
  id: string
  type: JobType
  status: JobStatus
  character: Character
  options: SimOptions
  items: string[] // Top Gear: selected bag and vault item keys
  drops?: DroptimizerRequest // Droptimizer: what to try, resolved when the job is created
  input?: string // Advanced: the checked raw simc input
  topGear?: TopGearSetup // Top Gear: gems, enchants and item level options
  progress: number
  stage?: string
  ahead?: number // queued jobs: sims that run before this one
  error?: string
  result?: QuickSimResult
  simcTag: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export type JobEvent =
  | { type: 'progress'; progress: number; stage: string }
  | { type: 'done'; status: 'done' | 'failed' | 'cancelled' }

export type Health = {
  status: 'ok' | 'degraded'
  mongo: 'ok' | 'down'
  simc: { simc: string; game: string; tag: string } | null
  queue: number // sims waiting, not counting the one running
}

export type ApiError = { error: { code: string; message: string; details?: unknown } }

// A sim in a list: enough for History without loading every result.
export type JobSummary = {
  id: string
  type: JobType
  status: JobStatus
  name: string
  className: string
  dps?: number
  createdAt: string
}

// This season's gems and enchants, from the SimC build's own data (see apps/server/scripts).
export type CatalogGem = { id: number; name: string; epic: boolean } // epic: unique, one per character
// itemId: the scroll, kit or spellthread that applies it, for its Wowhead tooltip (when known).
export type CatalogEnchant = { id: number; name: string; slot: EnchantSlot; itemId?: number }
// An upgrade track (e.g. Hero): the bonus id of each rank, rank 1 first.
export type UpgradeTrack = { name: string; ranks: number[] }
export type TierPiece = { id: number; name: string }
// A consumable as simc names it (token), with what Wowhead needs for its tooltip.
// note: what it gives, e.g. "Mastery" or "Primary stat".
export type Consumable = { token: string; name: string; itemId?: number; spellId?: number; note?: string }

export type Catalog = {
  consumables: Record<ConsumableKind, Consumable[]>
  gems: CatalogGem[]
  enchants: CatalogEnchant[]
  upgradeTracks: UpgradeTrack[]
  tier: Record<string, Record<string, TierPiece>> // class -> slot -> this season's tier piece
  socketBonus: number | null // bonus id that adds one socket (a jeweler's setting)
}
