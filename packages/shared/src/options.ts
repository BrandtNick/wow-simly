// Plain constants with no zod import, so the web bundle can use them cheaply.

export const fightStyles = [
  'Patchwerk',
  'CastingPatchwerk',
  'LightMovement',
  'HeavyMovement',
  'HecticAddCleave',
  'DungeonSlice',
] as const

export type FightStyle = (typeof fightStyles)[number]

export const jobTypes = ['quick', 'statweights', 'topgear'] as const

export type JobType = (typeof jobTypes)[number]

export const defaultSimOptions = {
  fightStyle: 'Patchwerk' as FightStyle,
  maxTime: 300,
  targets: 1,
  targetError: 0.2,
}
