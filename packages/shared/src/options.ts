// Plain constants with no zod import, so the web bundle can use them cheaply.

import type { JobStatus } from './index.ts'

export const fightStyles = [
  'Patchwerk',
  'CastingPatchwerk',
  'LightMovement',
  'HeavyMovement',
  'HecticAddCleave',
  'DungeonSlice',
] as const

export type FightStyle = (typeof fightStyles)[number]

export const regions = ['us', 'eu', 'kr', 'tw'] as const

export type Region = (typeof regions)[number]

export const jobTypes = ['quick', 'statweights', 'topgear', 'droptimizer', 'advanced'] as const

export type JobType = (typeof jobTypes)[number]

export const jobTypeLabels: Record<JobType, string> = {
  quick: 'Quick Sim',
  statweights: 'Stat Weights',
  topgear: 'Top Gear',
  droptimizer: 'Droptimizer',
  advanced: 'Advanced',
}

// Droptimizer: where an item drops sets its item level (see Settings).
export const raidDifficulties = ['lfr', 'normal', 'heroic', 'mythic'] as const
export const dungeonDifficulties = ['mythicPlus', 'vault'] as const
export const difficulties = [...raidDifficulties, ...dungeonDifficulties] as const

export type Difficulty = (typeof difficulties)[number]

export const difficultyLabels: Record<Difficulty, string> = {
  lfr: 'Raid Finder',
  normal: 'Normal',
  heroic: 'Heroic',
  mythic: 'Mythic',
  mythicPlus: 'Mythic+ end of run',
  vault: 'Mythic+ Great Vault',
}

export const defaultSimOptions = {
  fightStyle: 'Patchwerk' as FightStyle,
  maxTime: 300,
  targets: 1,
  targetError: 0.2,
}

// Consumables a sim can be told to use; each kind is one simc option (oil: temporary_enchant).
// Left out, simc picks its own default for the spec.
export const consumableKinds = ['flask', 'potion', 'food', 'augmentation', 'oil'] as const
export type ConsumableKind = (typeof consumableKinds)[number]
export const consumableLabels: Record<ConsumableKind, string> = {
  flask: 'Flask',
  potion: 'Potion',
  food: 'Food',
  augmentation: 'Augment rune',
  oil: 'Weapon oil',
}
// No consumables to offer: a catalog built before they were added, and tests.
export const noConsumables = { flask: [], potion: [], food: [], augmentation: [], oil: [] }

// Slot groups that take an enchant this season (the SimC catalog's enchants use these).
export const enchantSlots = ['head', 'shoulder', 'chest', 'legs', 'feet', 'finger', 'weapon'] as const
export type EnchantSlot = (typeof enchantSlots)[number]

export const enchantSlotLabels: Record<EnchantSlot, string> = {
  head: 'Head',
  shoulder: 'Shoulder',
  chest: 'Chest',
  legs: 'Legs',
  feet: 'Feet',
  finger: 'Rings',
  weapon: 'Weapon',
}

export const primaryStats = ['strength', 'agility', 'intellect'] as const

// Still to finish: waiting in the queue or simming.
export const isActive = (status: JobStatus) => status === 'queued' || status === 'running'
