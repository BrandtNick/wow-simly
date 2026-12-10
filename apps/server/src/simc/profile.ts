import type { Character, JobType, SimOptions } from 'shared'
import { statWeightLines } from './statweights.ts'

// Builds the .simc input from validated data only (see addon.ts).
// Output options (json2, html, threads) are passed as arguments by the runner.
export const buildProfile = (character: Character, options: SimOptions, type: JobType = 'quick'): string =>
  [
    `${character.className}="${character.name}"`,
    `spec=${character.spec}`,
    character.level > 0 && `level=${character.level}`,
    character.race && `race=${character.race}`,
    ...Object.entries(character.fields).map(([key, value]) => `${key}=${value}`),
    ...Object.entries(character.gear).map(([slot, item]) => `${slot}=${item}`),
    `fight_style=${options.fightStyle}`,
    `max_time=${options.maxTime}`,
    `desired_targets=${options.targets}`,
    `target_error=${options.targetError}`,
    ...(type === 'statweights' ? statWeightLines(character) : []),
  ]
    .filter(Boolean)
    .join('\n') + '\n'
