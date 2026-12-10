import type { GearItem, TopGear as Result } from 'shared'
import { formatNumber } from '../format.ts'

type Props = Result & { items: GearItem[] }

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${formatNumber(Math.abs(value))}`

export const TopGear = ({ combos, tried, items }: Props) => {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const baseline = combos.find((combo) => combo.changes.length === 0)?.dps ?? 0
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-muted">Top Gear</h2>
        <p className="text-muted">
          Best {combos.length} of {formatNumber(tried)} combinations
        </p>
      </div>
      <ol>
        {combos.map((combo, rank) => {
          const delta = combo.dps - baseline
          return (
            <li key={rank} className="grid grid-cols-[1fr_auto] gap-x-4 border-t border-border py-2">
              <div className="flex flex-col gap-0.5">
                {combo.changes.length === 0 ? (
                  <span className="text-muted">Equipped gear</span>
                ) : (
                  combo.changes.map(({ slot, key }) => {
                    const item = byKey.get(key)
                    return (
                      <span key={slot}>
                        <span className="tabular-nums text-accent">{item?.itemLevel}</span> {item?.name ?? key}
                        <span className="text-muted"> · {slot.replace('_', ' ')}</span>
                      </span>
                    )
                  })
                )}
              </div>
              <div className="text-right tabular-nums">
                <p className="font-semibold">{formatNumber(combo.dps)}</p>
                <p className={delta > 0 ? 'text-accent' : 'text-muted'}>
                  {combo.changes.length === 0 ? `± ${formatNumber(combo.dpsError)}` : signed(delta)}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
