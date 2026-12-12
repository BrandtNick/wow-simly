import type { Character } from 'shared'
import { titleCase } from './format.ts'

// Blizzard's class colors, as WoW shows them in the raid frames and chat.
const classColors: Record<string, string> = {
  deathknight: '#C41E3A',
  demonhunter: '#A330C9',
  druid: '#FF7C0A',
  evoker: '#33937F',
  hunter: '#AAD372',
  mage: '#3FC7EB',
  monk: '#00FF98',
  paladin: '#F48CBA',
  priest: '#FFFFFF',
  rogue: '#FFF468',
  shaman: '#0070DD',
  warlock: '#8788EE',
  warrior: '#C69B6D',
}

// Three classes are too dark to read on the dark background; these are lifted.
const readable: Record<string, string> = { deathknight: '#E8475F', demonhunter: '#C35BE6', shaman: '#3A93F5' }

export const classColor = (className: string) => readable[className] ?? classColors[className] ?? 'var(--text)'

export const classLabels: Record<string, string> = {
  deathknight: 'Death Knight',
  demonhunter: 'Demon Hunter',
}

// "90 Night Elf Devourer Demon Hunter"
export const characterLine = ({ level, race, spec, className }: Pick<Character, 'level' | 'race' | 'spec' | 'className'>) =>
  `${level} ${titleCase(race)} ${titleCase(spec)} ${classLabels[className] ?? titleCase(className)}`
