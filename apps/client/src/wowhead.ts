// Item tooltips and icons come from Wowhead's tooltip script (index.html), like
// Raidbots. A link's data-wowhead parameters make the tooltip match the exact
// item: bonus IDs (item level, sockets), enchant, gems and crafted stats.

import type { GearItem } from 'shared'
import { itemOption } from 'shared/gear'

declare global {
  interface Window {
    $WowheadPower?: { refreshLinks: () => void }
  }
}

// simc option -> Wowhead parameter. Lists use "/" in simc and ":" on Wowhead.
const params: [RegExp, string][] = [
  [/(?:^|,)bonus_id=([\d/]+)/, 'bonus'],
  [/(?:^|,)enchant_id=(\d+)/, 'ench'],
  [/(?:^|,)gem_id=([\d/]+)/, 'gems'],
  [/(?:^|,)crafted_stats=([\d/]+)/, 'crafted-stats'],
  [/(?:^|,)crafting_quality=(\d+)/, 'crafting-quality'],
  [/(?:^|,)ilevel=(\d+)/, 'ilvl'],
]

export const itemId = (item: string) => Number(itemOption(item, 'id') ?? 0)

// The ids of the equipped items, so tooltips can show set bonuses.
export const equippedPieces = (items: GearItem[]) => items.filter((item) => item.source === 'equipped').map((item) => itemId(item.item))

// pieces: ids of everything equipped, so set bonuses show as in game.
export const wowheadData = (item: string, pieces: number[] = []) =>
  [
    `item=${itemId(item)}`,
    ...params.flatMap(([pattern, name]) => {
      const value = pattern.exec(item)?.[1]
      return value ? [`${name}=${value.replaceAll('/', ':')}`] : []
    }),
    ...(pieces.length > 0 ? [`pcs=${pieces.join(':')}`] : []),
  ].join('&')

// Links rendered after page load get their icon and color on the next refresh.
// One refresh per frame, however many links mount.
let scheduled = false
export const refreshWowheadLinks = () => {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    window.$WowheadPower?.refreshLinks()
  })
}

// WoW's own icon art, from Wowhead's image host (the tooltip script loads from it too).
export const wowIcon = (name: string) => `https://wow.zamimg.com/images/wow/icons/large/${name}.jpg`
