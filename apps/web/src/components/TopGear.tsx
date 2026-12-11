import type { GearItem, TopGear as Result } from 'shared'
import { formatNumber } from '../format.ts'
import { Panel } from '../ui.tsx'
import { itemId } from '../wowhead.ts'
import { DeltaBar } from './DeltaBar.tsx'
import { ItemLink } from './ItemLink.tsx'

type Props = Result & { items: GearItem[] }

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${formatNumber(Math.abs(value))}`

export const TopGear = ({ combos, tried, smart, items }: Props) => {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const pieces = items.filter((item) => item.source === 'equipped').map((item) => itemId(item.item))
  const baseline = combos.find((combo) => combo.changes.length === 0 && !combo.extras?.length)?.dps ?? 0
  const maxDelta = Math.max(...combos.map((combo) => Math.abs(combo.dps - baseline)))
  return (
    <Panel title="Top Gear" aside={`Best ${combos.length} of ${formatNumber(tried)} combinations`}>
      {smart && (
        <p className="mb-3 text-muted">
          Smart Top Gear: tried {formatNumber(smart.singles)} changes one at a time, then simmed the best{' '}
          {formatNumber(smart.combined)} combinations together.
        </p>
      )}
      <ol className="-my-2">
        {combos.map((combo, rank) => {
          const delta = combo.dps - baseline
          const extras = combo.extras ?? []
          // The baseline: equipped gear with nothing changed.
          const isBaseline = combo.changes.length === 0 && extras.length === 0
          return (
            <li
              key={rank}
              className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 border-b border-border py-2.5 last:border-b-0 sm:grid-cols-[2rem_1fr_10rem_auto]"
            >
              <span className="text-faint tabular-nums">{rank + 1}</span>
              <div className="flex flex-col gap-0.5">
                {combo.changes.length === 0 && <span className="text-muted">Equipped gear</span>}
                {combo.changes.map(({ slot, key }) => {
                  const item = byKey.get(key)
                  if (key === 'empty:off_hand') return <span key={slot} className="text-muted">No off hand</span>
                  return (
                    <span key={slot}>
                      <span className="text-xs text-faint tabular-nums">{item?.itemLevel || ''}</span>{' '}
                      {item ? <ItemLink item={item.item} name={item.name} pieces={pieces} /> : key}
                      {item?.derived && <span className="ml-1.5 rounded-md bg-raised px-1.5 text-sm text-muted">{item.derived}</span>}
                      <span className="text-faint"> · {slot.replace('_', ' ')}</span>
                    </span>
                  )
                })}
                {extras.length > 0 && (
                  <span className="flex flex-wrap gap-1.5 pt-0.5">
                    {extras.map((extra) => (
                      <span key={extra} className="rounded-md bg-raised px-2 py-0.5 text-sm text-muted">
                        {extra}
                      </span>
                    ))}
                  </span>
                )}
              </div>
              <div className="hidden sm:block">
                {!isBaseline && <DeltaBar delta={delta} max={maxDelta} />}
              </div>
              <div className="text-right tabular-nums">
                <p>{formatNumber(combo.dps)}</p>
                <p className={delta > 0 ? 'text-accent' : 'text-faint'}>
                  {isBaseline ? `± ${formatNumber(combo.dpsError)}` : signed(delta)}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
