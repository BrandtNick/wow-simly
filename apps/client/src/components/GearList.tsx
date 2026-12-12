import type { GearItem } from 'shared'
import { canonicalSlot } from 'shared/gear'
import { titleCase } from '../format.ts'
import { itemId } from '../wowhead.ts'
import { ItemLink } from './ItemLink.tsx'

export const slotOrder = [
  'head',
  'neck',
  'shoulder',
  'back',
  'chest',
  'wrist',
  'hands',
  'waist',
  'legs',
  'feet',
  'finger1',
  'finger2',
  'trinket1',
  'trinket2',
  'main_hand',
  'off_hand',
]

const slotLabels: Record<string, string> = {
  finger1: 'Ring',
  finger2: 'Ring',
  trinket1: 'Trinket',
  trinket2: 'Trinket',
  main_hand: 'Main hand',
  off_hand: 'Off hand',
}


// Slot -> item level of the equipped items.
export const equippedLevels = (items: GearItem[]) =>
  Object.fromEntries(items.filter((item) => item.source === 'equipped').map((item) => [item.slot, item.itemLevel]))

export const slotLabel = (slot: string) => slotLabels[canonicalSlot(slot)] ?? titleCase(canonicalSlot(slot))

// "abyssal_doomhounds_coreguard,id=1" -> "Abyssal Doomhounds Coreguard"; addon exports leave the name out.
// Wowhead replaces it with the real name once its script has loaded.
export const itemName = (item: string) => {
  const name = item.split(',')[0]
  return name ? titleCase(name) : `Item ${itemId(item)}`
}

type Props = {
  gear: Record<string, string> // slot -> simc item string
  levels: Record<string, number> // slot -> item level; 0 or missing shows nothing
  columnsClass?: string // grid columns, e.g. 'sm:grid-cols-2'
}

// Equipped items with icons; hovering one shows its Wowhead tooltip, set bonus included.
export const GearList = ({ gear, levels, columnsClass = '' }: Props) => {
  const pieces = Object.values(gear).map(itemId)
  const rows = Object.entries(gear)
    .map(([original, item]) => ({ slot: canonicalSlot(original), original, item }))
    .filter(({ slot }) => slotOrder.includes(slot))
    .sort((a, b) => slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot))
  return (
    <ul className={`-mx-2 grid gap-x-4 gap-y-0.5 ${columnsClass}`}>
      {rows.map(({ slot, original, item }) => (
        <li key={slot} className="flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-raised/60">
          <span className="min-w-0 flex-1 truncate">
            <ItemLink item={item} name={itemName(item)} pieces={pieces} icon="medium" rename />
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-sm tabular-nums">{levels[slot] || levels[original] || ''}</span>
            <span className="block text-xs text-faint">{slotLabel(slot)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
