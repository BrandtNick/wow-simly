import type { GearItem, TopGear as Result } from 'shared'
import { formatNumber } from '../format.ts'
import { Panel } from '../ui.tsx'
import { itemId } from '../wowhead.ts'
import { ItemLink } from './ItemLink.tsx'

type Props = Result & { items: GearItem[] }

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${formatNumber(Math.abs(value))}`

export const TopGear = ({ combos, tried, items }: Props) => {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const pieces = items.filter((item) => item.source === 'equipped').map((item) => itemId(item.item))
  const baseline = combos.find((combo) => combo.changes.length === 0)?.dps ?? 0
  return (
    <Panel title="Top Gear" aside={`Best ${combos.length} of ${formatNumber(tried)} combinations`}>
      <ol className="-my-2">
        {combos.map((combo, rank) => {
          const delta = combo.dps - baseline
          return (
            <li key={rank} className="grid grid-cols-[2rem_1fr_auto] gap-x-3 border-b border-border py-2.5 last:border-b-0">
              <span className="font-mono text-faint">{rank + 1}</span>
              <div className="flex flex-col gap-0.5">
                {combo.changes.length === 0 ? (
                  <span className="text-muted">Equipped gear</span>
                ) : (
                  combo.changes.map(({ slot, key }) => {
                    const item = byKey.get(key)
                    return (
                      <span key={slot}>
                        <span className="font-mono text-xs text-faint">{item?.itemLevel}</span>{' '}
                        {item ? <ItemLink item={item.item} name={item.name} pieces={pieces} /> : key}
                        <span className="text-faint"> · {slot.replace('_', ' ')}</span>
                      </span>
                    )
                  })
                )}
              </div>
              <div className="text-right font-mono tabular-nums">
                <p>{formatNumber(combo.dps)}</p>
                <p className={delta > 0 ? 'text-accent' : 'text-faint'}>
                  {combo.changes.length === 0 ? `± ${formatNumber(combo.dpsError)}` : signed(delta)}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
