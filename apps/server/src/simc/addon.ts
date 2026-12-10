import type { Character, GearItem, ItemSource } from 'shared'

// Only these keys and values ever reach simc. Everything else in the pasted
// text is dropped, so a paste cannot set file or network options (PLAN 4.3).

const classNames = new Set([
  'warrior', 'paladin', 'hunter', 'rogue', 'priest', 'deathknight', 'shaman',
  'mage', 'warlock', 'monk', 'druid', 'demonhunter', 'evoker',
])

const gearSlots = new Set([
  'head', 'neck', 'shoulder', 'shoulders', 'back', 'chest', 'wrist', 'wrists', 'hands',
  'waist', 'legs', 'feet', 'finger1', 'finger2', 'trinket1', 'trinket2', 'main_hand', 'off_hand',
  'shirt', 'tabard',
])

const fieldPatterns = new Map<string, RegExp>([
  ['spec', /^[a-z_]+$/],
  ['level', /^\d{1,3}$/],
  ['race', /^[a-z_]+$/],
  ['region', /^[a-z]{2}$/],
  ['server', /^[\p{L}\p{N}_'-]+$/u],
  ['role', /^[a-z]+$/],
  ['professions', /^[a-z0-9_=/]*$/],
  ['talents', /^[A-Za-z0-9+/]+$/],
  ['omnium_talents', /^[0-9:/]+$/],
])

const itemOptions = new Set([
  'id', 'bonus_id', 'enchant_id', 'gem_id', 'crafted_stats', 'crafting_quality',
  'context', 'drop_level', 'ilevel', 'redirected_base_stats', 'content_tuning',
  // Armory profiles (see armory.ts) give stats, enchants and gems by value.
  'stats', 'enchant', 'gems',
])

const namePattern = /^[\p{L}\p{N} _'-]{1,64}$/u
const itemNamePattern = /^[a-z0-9_]*$/
const itemValuePattern = /^[A-Za-z0-9_/:.-]+$/
const linePattern = /^([a-z0-9_]+)\s*=\s*(.*)$/

type ItemResult = { item: string | null; warnings: string[] }

const parseItem = (slot: string, value: string): ItemResult => {
  const [name = '', ...options] = value.split(',')
  const warnings: string[] = []
  const kept = options.filter((option) => {
    const [key = '', val = ''] = option.split('=')
    const ok = itemOptions.has(key) && itemValuePattern.test(val)
    if (!ok) warnings.push(`Dropped "${key}" on ${slot}`)
    return ok
  })
  if (!kept.some((option) => option.startsWith('id='))) {
    return { item: null, warnings: [...warnings, `Dropped ${slot}: no item id`] }
  }
  return { item: [itemNamePattern.test(name) ? name : '', ...kept].join(','), warnings }
}

export type ParseOutcome =
  | { ok: true; character: Character; warnings: string[] }
  | { ok: false; error: string }

// "# Abyssal Doomhound's Legwraps (321)" names the item on the next line.
const labelPattern = /^#\s*(.+?)\s*\((\d+)\)$/
// "### Gear from Bags" starts a section of commented-out items.
const sectionPattern = /^###\s*(.+)$/
const commentedItemPattern = /^#\s*([a-z0-9_]+)=(.*)$/

const sectionSource = (title: string): ItemSource | null =>
  /bags/i.test(title) ? 'bag' : /weekly reward|vault/i.test(title) ? 'vault' : null

type Label = { name: string; itemLevel: number }

export const parseAddonString = (text: string): ParseOutcome => {
  let className = ''
  let name = ''
  const fields: Record<string, string> = {}
  const gear: Record<string, string> = {}
  const items: GearItem[] = []
  const warnings: string[] = []
  let label: Label | null = null
  let section: ItemSource | null = null

  const addItem = (slot: string, value: string, source: ItemSource) => {
    const { item, warnings: itemWarnings } = parseItem(slot, value)
    warnings.push(...itemWarnings)
    if (!item) return null
    const count = items.filter((existing) => existing.source === source).length
    items.push({
      key: source === 'equipped' ? `equipped:${slot}` : `${source}:${count}`,
      slot,
      item,
      name: label?.name ?? slot,
      itemLevel: label?.itemLevel ?? 0,
      source,
    })
    label = null
    return item
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('#')) {
      const sectionMatch = line.match(sectionPattern)
      const labelMatch = line.match(labelPattern)
      const itemMatch = line.match(commentedItemPattern)
      if (sectionMatch) section = sectionSource(sectionMatch[1]!)
      else if (labelMatch) label = { name: labelMatch[1]!, itemLevel: Number(labelMatch[2]) }
      else if (itemMatch && section && gearSlots.has(itemMatch[1]!)) addItem(itemMatch[1]!, itemMatch[2]!, section)
      continue
    }
    if (line === '') continue

    const match = line.match(linePattern)
    if (!match) {
      warnings.push(`Ignored line: ${line.slice(0, 60)}`)
      continue
    }
    const [, key = '', value = ''] = match

    if (classNames.has(key)) {
      if (className) {
        warnings.push('Only the first character in the paste is used')
        break
      }
      const unquoted = value.replace(/^"(.*)"$/, '$1')
      if (!namePattern.test(unquoted)) return { ok: false, error: 'Character name is not valid' }
      className = key
      name = unquoted
    } else if (gearSlots.has(key)) {
      const item = addItem(key, value, 'equipped')
      if (item) gear[key] = item
    } else if (fieldPatterns.has(key)) {
      if (fieldPatterns.get(key)?.test(value)) fields[key] = value
      else warnings.push(`Ignored ${key}: unexpected value`)
    } else if (key !== 'checksum') {
      warnings.push(`Ignored "${key}" (not supported)`)
    }
  }

  if (!className) return { ok: false, error: 'No character found. Paste the full /simc export.' }
  const { spec, level, race, ...rest } = fields
  if (!spec) return { ok: false, error: 'The export has no spec= line' }

  return {
    ok: true,
    character: { className, name, spec, level: Number(level ?? 0), race: race ?? '', fields: rest, gear, items },
    warnings,
  }
}
