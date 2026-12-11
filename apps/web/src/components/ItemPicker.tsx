import type { GearItem } from 'shared'
import { countCombos, gearGroups, groupItems, maxCombos } from 'shared/gear'
import { formatNumber } from '../format.ts'
import { Panel } from '../ui.tsx'

type Props = { items: GearItem[]; selected: ReadonlySet<string>; onToggle: (key: string) => void }

const ItemChip = ({ item, active, onClick }: { item: GearItem; active: boolean; onClick?: () => void }) => (
  <button
    type="button"
    disabled={!onClick}
    onClick={onClick}
    aria-pressed={active}
    className={`flex items-center gap-2 rounded-sm border px-2.5 py-1.5 text-left ${
      active ? 'border-accent bg-raised text-text' : 'border-border-strong text-muted hover:border-text hover:text-text'
    } disabled:cursor-default`}
  >
    <span className={`font-mono text-xs tabular-nums ${active ? 'text-accent' : 'text-faint'}`}>{item.itemLevel}</span>
    <span>{item.name}</span>
    {item.source !== 'bag' && <span className="text-xs text-faint">{item.source}</span>}
  </button>
)

export const ItemPicker = ({ items, selected, onToggle }: Props) => {
  const groups = gearGroups
    .map((group) => ({ group, items: groupItems(items, group) }))
    .filter(({ items }) => items.some((item) => item.source !== 'equipped'))
  const combos = countCombos(items, selected)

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
                  <ItemChip key={item.key} item={item} active />
                ) : (
                  <ItemChip key={item.key} item={item} active={selected.has(item.key)} onClick={() => onToggle(item.key)} />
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
