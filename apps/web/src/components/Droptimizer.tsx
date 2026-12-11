import type { DropResult, Droptimizer as Result } from 'shared'
import { difficultyLabels } from 'shared/options'
import { formatNumber } from '../format.ts'
import { Panel } from '../ui.tsx'
import { DeltaBar } from './DeltaBar.tsx'
import { ItemLink } from './ItemLink.tsx'

type Props = Result & { baseline: number; pieces: number[] }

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

export const Droptimizer = ({ instance, difficulty, itemLevel, drops, skipped = [], baseline, pieces }: Props) => {
  const best = bestPerItem(drops) // drops come sorted best first
  const upgrades = best.filter((drop) => drop.dps > baseline).length
  const maxDelta = Math.max(...best.map((drop) => Math.abs(drop.dps - baseline)))
  return (
    <Panel
      title={`${instance} · ${difficultyLabels[difficulty]} · item level ${itemLevel}`}
      aside={`${upgrades} ${upgrades === 1 ? 'upgrade' : 'upgrades'} of ${best.length} drops`}
    >
      <div className="flex flex-col gap-4">
        {byEncounter(best).map(({ encounter, drops }) => (
          <div key={encounter}>
            <h3 className="mb-1 border-b border-border pb-1 font-medium text-muted">{encounter}</h3>
            <ul>
              {drops.map((drop) => {
                const delta = drop.dps - baseline
                return (
                  <li key={drop.itemId} className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-1 sm:grid-cols-[1fr_10rem_5rem]">
                    <span>
                      <ItemLink item={`,id=${drop.itemId},ilevel=${itemLevel}`} name={drop.name} pieces={pieces} />
                      <span className="text-faint"> · {drop.slot.replace('_', ' ')}</span>
                    </span>
                    <span className="hidden sm:block">
                      <DeltaBar delta={delta} max={maxDelta} />
                    </span>
                    <span className={`text-right tabular-nums ${delta > 0 ? 'text-accent' : 'text-faint'}`}>
                      {signed(delta)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
        {skipped.length > 0 && (
          <p className="border-l-2 border-warning pl-3 text-xs text-warning">
            Not simmed, SimC crashed on: {skipped.join(', ')}. This is a SimC bug with these items.
          </p>
        )}
      </div>
    </Panel>
  )
}
