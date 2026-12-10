import type { GearItem } from 'shared'
import { countCombos, gearGroups, groupItems, maxCombos } from 'shared/gear'
import { formatNumber } from '../format.ts'

type Props = { items: GearItem[]; selected: ReadonlySet<string>; onToggle: (key: string) => void }

const ItemChip = ({ item, active, onClick }: { item: GearItem; active: boolean; onClick?: () => void }) => (
  <button
    type="button"
    disabled={!onClick}
    onClick={onClick}
    className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-left ${
      active ? 'border-accent text-text' : 'border-border text-muted hover:text-text'
    } disabled:cursor-default`}
  >
    <span className="tabular-nums text-accent">{item.itemLevel}</span>
    <span>{item.name}</span>
    {item.source !== 'bag' && <span className="text-xs text-muted">{item.source}</span>}
  </button>
)

export const ItemPicker = ({ items, selected, onToggle }: Props) => {
  const groups = gearGroups
    .map((group) => ({ group, items: groupItems(items, group) }))
    .filter(({ items }) => items.some((item) => item.source !== 'equipped'))
  const combos = countCombos(items, selected)

  if (groups.length === 0) return <p className="text-muted">No bag or vault items in this export.</p>
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-muted">Items to try</h2>
        <p className={combos > maxCombos ? 'text-red-400' : 'text-muted'}>
          {formatNumber(combos)} {combos === 1 ? 'combination' : 'combinations'} (max {formatNumber(maxCombos)})
        </p>
      </div>
      {groups.map(({ group, items }) => (
        <div key={group.id} className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[7rem_1fr]">
          <p className="text-muted">{group.label}</p>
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
      <p className="text-xs text-muted">Equipped items are always included. Weapons are not compared yet.</p>
    </section>
  )
}
