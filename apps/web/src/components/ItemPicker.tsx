import type { GearItem } from 'shared'
import { gearGroups, groupItems, maxCombos } from 'shared/gear'
import { formatNumber } from '../format.ts'
import { Panel, ToggleChip } from '../ui.tsx'
import { itemId } from '../wowhead.ts'
import { ItemLink } from './ItemLink.tsx'

// combos: every combination Top Gear would run, gem and enchant variants included.
type Props = { items: GearItem[]; selected: ReadonlySet<string>; onToggle: (key: string) => void; combos: number }

type ChipProps = { item: GearItem; active: boolean; pieces: number[]; onToggle?: () => void }

// The item name shows Wowhead's tooltip on hover and toggles on click.
const ItemChip = ({ item, active, pieces, onToggle }: ChipProps) => (
  <ToggleChip checked={active} onToggle={onToggle}>
    <span className={`text-xs tabular-nums ${active ? 'text-accent' : 'text-faint'}`}>{item.itemLevel || ''}</span>
    <ItemLink
      item={item.item}
      name={item.name}
      pieces={pieces}
      tabIndex={-1}
      onClick={(event) => {
        event.preventDefault()
        onToggle?.()
      }}
    />
    {item.source !== 'bag' && <span className="text-xs text-faint">{item.source}</span>}
  </ToggleChip>
)

export const ItemPicker = ({ items, selected, onToggle, combos }: Props) => {
  const groups = gearGroups
    .map((group) => ({ group, items: groupItems(items, group) }))
    .filter(({ items }) => items.some((item) => item.source !== 'equipped'))
  const pieces = items.filter((item) => item.source === 'equipped').map((item) => itemId(item.item))

  if (groups.length === 0) return <p className="text-muted">No bag or vault items in this export.</p>
  return (
    <Panel
      title="Items to try"
      aside={
        <span className={combos > maxCombos ? 'text-danger' : undefined}>
          {formatNumber(combos)} {combos === 1 ? 'combination' : 'combinations'} of max {formatNumber(maxCombos)}
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        {groups.map(({ group, items }) => (
          <div key={group.id} className="grid gap-2 border-b border-border pb-3 sm:grid-cols-[7rem_1fr]">
            <p className="pt-1.5 text-muted">{group.label}</p>
            <div className="flex flex-wrap gap-2">
              {items.map((item) =>
                item.source === 'equipped' ? (
                  <ItemChip key={item.key} item={item} pieces={pieces} active />
                ) : (
                  <ItemChip
                  key={item.key}
                  item={item}
                  pieces={pieces}
                  active={selected.has(item.key)}
                  onToggle={() => onToggle(item.key)}
                />
                ),
              )}
            </div>
          </div>
        ))}
        <p className="text-xs text-faint">Equipped items are always included. A two-hander is tried without an off hand.</p>
      </div>
    </Panel>
  )
}
