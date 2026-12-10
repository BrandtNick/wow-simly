import type { Character, SimOptions } from 'shared'

// Builds the .simc input from validated data only (see addon.ts).
// Output options (json2, html, threads) are passed as arguments by the runner.
// extra: lines for the sim type, e.g. scale factors or profilesets.
export const buildProfile = (character: Character, options: SimOptions, extra: string[] = []): string =>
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
    ...extra,
  ]
    .filter(Boolean)
    .join('\n') + '\n'
