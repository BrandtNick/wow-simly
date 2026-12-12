import type { Character, SimOptions } from 'shared'

// The character as simc input lines, from validated data only (see addon.ts).
export const characterLines = (character: Character): string[] =>
  [
    `${character.className}="${character.name}"`,
    `spec=${character.spec}`,
    character.level > 0 && `level=${character.level}`,
    character.race && `race=${character.race}`,
    ...Object.entries(character.fields).map(([key, value]) => `${key}=${value}`),
    ...Object.entries(character.gear).map(([slot, item]) => `${slot}=${item}`),
  ].filter((line) => typeof line === 'string')

export const optionLines = (options: SimOptions): string[] => [
  `fight_style=${options.fightStyle}`,
  `max_time=${options.maxTime}`,
  `desired_targets=${options.targets}`,
  `target_error=${options.targetError}`,
]

// The chosen consumables; simc uses its own default for any kind left out.
// An oil goes on both hands: simc ignores it on a shield or held item.
export const consumableLines = ({ consumables = {} }: SimOptions): string[] =>
  Object.entries(consumables).map(([kind, token]) =>
    kind === 'oil' ? `temporary_enchant=main_hand:${token}/off_hand:${token}` : `${kind}=${token}`,
  )

// Output options (json2, html, threads) are passed as arguments by the runner.
// extra: lines for the sim type, e.g. scale factors or profilesets.
export const buildProfile = (character: Character, options: SimOptions, extra: string[] = []): string =>
  [...characterLines(character), ...consumableLines(options), ...optionLines(options), ...extra].join('\n') + '\n'

// simc cannot unset a fight style, and a fight style replaces custom raid
// events, so the form's one is left out when the input sets either.
const setsFight = (input: string) => /(^|\s)(fight_style|raid_events)\+?=/m.test(input)

// Advanced mode: the form options first, so lines in the input override them.
export const advancedProfile = (input: string, options: SimOptions): string =>
  [...optionLines(options).filter((line) => !(line.startsWith('fight_style=') && setsFight(input))), input].join('\n') +
  '\n'
