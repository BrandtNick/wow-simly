import type { GearItem } from 'shared'
import { countCombos, gearGroups, groupItems, maxCombos } from 'shared/gear'
import { formatNumber } from '../format.ts'
import { Panel } from '../ui.tsx'
import { itemId } from '../wowhead.ts'
import { ItemLink } from './ItemLink.tsx'

type Props = { items: GearItem[]; selected: ReadonlySet<string>; onToggle: (key: string) => void }

type ChipProps = { item: GearItem; active: boolean; pieces: number[]; onToggle?: () => void }

// A checkbox label: the box handles keyboard and screen readers, the item
// name shows Wowhead's tooltip on hover and toggles on click.
const ItemChip = ({ item, active, pieces, onToggle }: ChipProps) => (
  <label
    className={`flex items-center gap-2 rounded-sm border px-2.5 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
      active ? 'border-accent bg-raised' : 'border-border-strong hover:border-text'
    } ${onToggle ? 'cursor-pointer' : ''}`}
  >
    <input type="checkbox" className="sr-only" checked={active} disabled={!onToggle} onChange={onToggle} />
    <span className={`font-mono text-xs tabular-nums ${active ? 'text-accent' : 'text-faint'}`}>{item.itemLevel}</span>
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
  </label>
)

export const ItemPicker = ({ items, selected, onToggle }: Props) => {
  const groups = gearGroups
    .map((group) => ({ group, items: groupItems(items, group) }))
    .filter(({ items }) => items.some((item) => item.source !== 'equipped'))
  const combos = countCombos(items, selected)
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
        <p className="text-xs text-faint">Equipped items are always included. Weapons are not compared yet.</p>
      </div>
    </Panel>
  )
}
