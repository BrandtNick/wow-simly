import type { DropResult, Droptimizer as Result } from 'shared'
import { difficultyLabels } from 'shared/options'
import { formatNumber } from '../format.ts'

type Props = Result & { baseline: number }

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${formatNumber(Math.abs(value))}`

// Rings and trinkets are simmed in both slots; keep each item's best slot.
const bestPerItem = (drops: DropResult[]) =>
  drops.filter((drop, i) => drops.findIndex((other) => other.itemId === drop.itemId) === i)

// Bosses in the order their best drop ranks.
const byEncounter = (drops: DropResult[]) =>
  [...new Set(drops.map((drop) => drop.encounter))].map((encounter) => ({
    encounter,
    drops: drops.filter((drop) => drop.encounter === encounter),
  }))

export const Droptimizer = ({ instance, difficulty, itemLevel, drops, skipped = [], baseline }: Props) => {
  const best = bestPerItem(drops) // drops come sorted best first
  const upgrades = best.filter((drop) => drop.dps > baseline).length
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-muted">
          {instance} · {difficultyLabels[difficulty]} · item level {itemLevel}
        </h2>
        <p className="text-muted">
          {upgrades} {upgrades === 1 ? 'upgrade' : 'upgrades'} of {best.length} drops
        </p>
      </div>
      {byEncounter(best).map(({ encounter, drops }) => (
        <div key={encounter} className="border-t border-border pt-3">
          <h3 className="mb-1 font-semibold">{encounter}</h3>
          <ul>
            {drops.map((drop) => {
              const delta = drop.dps - baseline
              return (
                <li key={drop.itemId} className="grid grid-cols-[1fr_auto] gap-x-4 py-1">
                  <span>
                    {drop.name}
                    <span className="text-muted"> · {drop.slot.replace('_', ' ')}</span>
                  </span>
                  <span className={`tabular-nums ${delta > 0 ? 'font-semibold text-accent' : 'text-muted'}`}>
                    {signed(delta)}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {skipped.length > 0 && (
        <p className="border-t border-border pt-3 text-xs text-amber-400">
          Not simmed, SimC crashed on: {skipped.join(', ')}. These are likely newer than this SimC build.
        </p>
      )}
    </section>
  )
}
