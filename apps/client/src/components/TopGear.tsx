import { useQuery } from '@tanstack/react-query'
import type { GearItem, TopGear as Result, TopGearCombo } from 'shared'
import { canonicalSlot } from 'shared/gear'
import { getCatalog } from '../api.ts'
import { formatNumber, signed } from '../format.ts'
import { Panel } from '../ui.tsx'
import { equippedPieces } from '../wowhead.ts'
import { DeltaBar } from './DeltaBar.tsx'
import { slotLabel, slotOrder } from './GearList.tsx'
import { ItemLink } from './ItemLink.tsx'

type Props = Result & { items: GearItem[] }
type Lookups = { byKey: Map<string, GearItem>; equipped: Map<string, GearItem>; pieces: number[] }
type Change = TopGearCombo['changes'][number]

const signedPercent = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}%`

// Gold, silver and bronze for the top three.
const medals = ['#e6b84c', '#c3cad6', '#c98a55']

const Rank = ({ rank }: { rank: number }) => {
  const medal = medals[rank]
  if (!medal) return <span className="pl-1 text-faint tabular-nums">{rank + 1}</span>
  return (
    <span
      className="grid size-6 place-items-center rounded-full font-display text-sm font-bold"
      style={{ color: medal, background: `color-mix(in oklab, ${medal} 18%, transparent)`, boxShadow: `inset 0 0 0 1px ${medal}` }}
    >
      {rank + 1}
    </span>
  )
}

const isEquipped = (combo: TopGearCombo) => combo.changes.length === 0 && !combo.extras?.length

// One change: the slot, the new item with its copy tag, and the item it replaces.
const Swap = ({ change, byKey, equipped, pieces }: { change: Change } & Lookups) => {
  const slot = canonicalSlot(change.slot)
  const item = byKey.get(change.key)
  const old = equipped.get(slot)
  return (
    <li className="grid grid-cols-[3.75rem_1fr] items-baseline gap-x-2 sm:grid-cols-[5.5rem_1fr] sm:gap-x-3">
      <span className="text-sm text-faint">{slotLabel(slot)}</span>
      <span className="min-w-0">
        {item ? (
          <>
            <span className="text-sm text-faint tabular-nums">{item.itemLevel || ''}</span>{' '}
            <ItemLink item={item.item} name={item.name} pieces={pieces} />
            {item.derived && <span className="ml-1.5 rounded-md bg-raised px-1.5 text-sm text-muted">{item.derived}</span>}
          </>
        ) : (
          <span className="text-muted">No off hand</span>
        )}
        {old && old.name !== item?.name && <span className="text-sm text-faint"> replaces {old.name}</span>}
      </span>
    </li>
  )
}

// A gem or enchant the set also tries, e.g. "Ring: Thalassian Haste", with the Wowhead tooltip
// of the gem or of the enchant's scroll when the catalog knows it.
const Extra = ({ label }: { label: string }) => {
  const { data: catalog } = useQuery({ queryKey: ['catalog'], queryFn: getCatalog, staleTime: Infinity })
  const [kind, name] = label.split(': ')
  const itemId = name && (catalog?.gems.find((gem) => gem.name === name)?.id ?? catalog?.enchants.find((enchant) => enchant.name === name)?.itemId)
  return (
    <li className="w-fit rounded-md bg-raised px-2 py-0.5 text-sm text-muted">
      {itemId ? (
        <>
          {kind}: <ItemLink item={`,id=${itemId}`} name={name} icon="tiny" />
        </>
      ) : (
        label
      )}
    </li>
  )
}

const Swaps = ({ combo, ...lookups }: { combo: TopGearCombo } & Lookups) => (
  <ul className="flex flex-col gap-1">
    {combo.changes.map((change) => (
      <Swap key={change.slot} change={change} {...lookups} />
    ))}
    {combo.extras?.map((extra) => <Extra key={extra} label={extra} />)}
  </ul>
)

// The whole set as icons in slot order, like the in-game character sheet: changed slots ringed, the rest dimmed.
const SetStrip = ({ combo, byKey, equipped, pieces }: { combo: TopGearCombo } & Lookups) => {
  const changed = new Map(combo.changes.map((change) => [canonicalSlot(change.slot), change.key]))
  return (
    <ul className="hidden flex-wrap gap-1.5 sm:flex" aria-label="The full set">
      {slotOrder.map((slot) => {
        const key = changed.get(slot)
        const item = key ? byKey.get(key) : equipped.get(slot)
        return (
          <li
            key={slot}
            title={slotLabel(slot)}
            className={`flex size-7 items-center justify-center overflow-hidden rounded-md ${
              key ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'opacity-40'
            }`}
          >
            {item ? <ItemLink item={item.item} name="" pieces={pieces} icon="small" /> : <span className="size-full bg-raised" />}
          </li>
        )
      })}
    </ul>
  )
}

// The winner, spelled out: what it gains and every swap to make.
const Best = ({ combo, baseline, tried, ...lookups }: { combo: TopGearCombo; baseline: number; tried: number } & Lookups) => {
  if (isEquipped(combo)) {
    return (
      <div className="rounded-xl border border-border bg-raised/50 p-4">
        <p className="text-lg font-semibold">Your equipped gear is already the best</p>
        <p className="text-muted">None of the {formatNumber(tried)} combinations beat it.</p>
      </div>
    )
  }
  const delta = combo.dps - baseline
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent/5 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-muted">Best combination</span>
          <span className="font-display text-2xl font-semibold text-accent tabular-nums">{signed(delta)} DPS</span>
          <span className="text-muted tabular-nums">({signedPercent((delta / baseline) * 100)})</span>
        </p>
        <p className="text-muted tabular-nums">
          {formatNumber(combo.dps)} vs {formatNumber(baseline)} equipped
        </p>
      </div>
      <Swaps combo={combo} {...lookups} />
    </div>
  )
}

export const TopGear = ({ combos, tried, smart, items }: Props) => {
  const worn = items.filter((item) => item.source === 'equipped')
  const lookups: Lookups = {
    byKey: new Map(items.map((item) => [item.key, item])),
    equipped: new Map(worn.map((item) => [canonicalSlot(item.slot), item])),
    pieces: equippedPieces(items),
  }
  const baseline = combos.find(isEquipped)?.dps ?? 0
  const maxDelta = Math.max(...combos.map((combo) => Math.abs(combo.dps - baseline)))
  const columns = 'grid grid-cols-[1.5rem_1fr_auto] gap-x-3 sm:grid-cols-[2rem_1fr_6rem_10rem] sm:gap-x-4'
  return (
    <Panel title="Top Gear" aside={`Best ${combos.length} of ${formatNumber(tried)} combinations`}>
      <div className="flex flex-col gap-5">
        {smart && (
          <p className="text-muted">
            Smart Top Gear: tried {formatNumber(smart.singles)} changes one at a time, then simmed the best{' '}
            {formatNumber(smart.combined)} combinations together.
          </p>
        )}
        {combos[0] && <Best combo={combos[0]} baseline={baseline} tried={tried} {...lookups} />}
        <div>
          <div className={`${columns} border-b border-border pb-2 text-sm text-faint`}>
            <span className="pl-1">#</span>
            <span>Set</span>
            <span className="text-right">DPS</span>
            <span className="hidden text-right sm:block">vs equipped</span>
          </div>
          <ol>
            {combos.map((combo, rank) => {
              const delta = combo.dps - baseline
              const equippedRow = isEquipped(combo)
              return (
                <li
                  key={rank}
                  className={`${columns} items-center border-b border-border py-3 last:border-b-0 ${
                    equippedRow ? 'bg-raised/40' : delta < 0 ? 'opacity-70' : ''
                  }`}
                >
                  <Rank rank={rank} />
                  <div className="flex min-w-0 flex-col gap-2">
                    <SetStrip combo={combo} {...lookups} />
                    {equippedRow ? (
                      <span className="w-fit rounded-md bg-raised px-2 py-0.5 text-sm text-muted">Currently equipped</span>
                    ) : (
                      <Swaps combo={combo} {...lookups} />
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <p>{formatNumber(combo.dps)}</p>
                    {/* Phones have no "vs equipped" column, so the change sits under the DPS. */}
                    <p className={`text-sm sm:hidden ${delta > 0 ? 'text-accent' : 'text-faint'}`}>
                      {equippedRow ? `± ${formatNumber(combo.dpsError)}` : signed(delta)}
                    </p>
                  </div>
                  <div className="hidden flex-col items-end gap-1.5 tabular-nums sm:flex">
                    {equippedRow ? (
                      <span className="text-faint">± {formatNumber(combo.dpsError)}</span>
                    ) : (
                      <>
                        <span className={delta > 0 ? 'text-accent' : 'text-faint'}>
                          {signed(delta)} <span className="text-sm">({signedPercent((delta / baseline) * 100)})</span>
                        </span>
                        <DeltaBar delta={delta} max={maxDelta} />
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </Panel>
  )
}
