import type { ReactNode } from 'react'
import type { Job } from 'shared'
import { countTopGear, defaultTopGearSetup } from 'shared/gear'
import { difficultyLabels } from 'shared/options'
import { formatNumber } from '../format.ts'
import { Panel } from '../ui.tsx'
import { itemId } from '../wowhead.ts'
import { GearList, slotLabel } from './GearList.tsx'
import { ItemLink } from './ItemLink.tsx'

const columns = 'grid gap-x-4 gap-y-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'

const Row = ({ link, level, label }: { link: ReactNode; level: number; label: string }) => (
  <li className="flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5">
    <span className="min-w-0 flex-1 truncate">{link}</span>
    <span className="shrink-0 text-right">
      <span className="block text-sm tabular-nums">{level || ''}</span>
      <span className="block text-xs text-faint">{label}</span>
    </span>
  </li>
)

// Top Gear: the items picked and the copies made (upgrades, sockets, tier), with the extras tried.
const TopGearContents = ({ job }: { job: Job }) => {
  const setup = job.topGear ?? defaultTopGearSetup
  const picked = new Set(job.items)
  const items = job.character.items.filter((item) => picked.has(item.key) || item.derived)
  const pieces = job.character.items.filter((item) => item.source === 'equipped').map((item) => itemId(item.item))
  const gems = setup.gems.length + setup.epicGems.length
  const enchants = Object.values(setup.enchants).flat().length
  const extras = [
    gems > 0 && `${gems} ${gems === 1 ? 'gem' : 'gems'}`,
    enchants > 0 && `${enchants} ${enchants === 1 ? 'enchant' : 'enchants'}`,
    setup.minItemLevel !== undefined && `everything at item level ${setup.minItemLevel} or more`,
  ].filter(Boolean)
  const combos = countTopGear(job.character.items, picked, setup)
  return (
    <Panel title="Items to try" aside={`${formatNumber(combos)} ${combos === 1 ? 'combination' : 'combinations'}`}>
      <div className="flex flex-col gap-3">
        {items.length > 0 ? (
          <ul className={`-mx-2 ${columns}`}>
            {items.map((item) => (
              <Row
                key={item.key}
                link={<ItemLink item={item.item} name={item.name} pieces={pieces} icon="medium" />}
                level={item.itemLevel}
                label={item.derived ?? slotLabel(item.slot)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted">No items picked: only the equipped gear.</p>
        )}
        {extras.length > 0 && <p className="text-muted">Also tries {extras.join(' · ')}.</p>}
      </div>
    </Panel>
  )
}

// What the running sim works on: the items Top Gear tries, the drops, or the gear worn.
export const JobContents = ({ job }: { job: Job }) => {
  if (job.type === 'topgear') return <TopGearContents job={job} />
  if (job.type === 'droptimizer' && job.drops) {
    const { instance, difficulty, itemLevel, candidates } = job.drops
    return (
      <Panel title={`${instance} · ${difficultyLabels[difficulty]}`} aside={`${candidates.length} drops at item level ${itemLevel}`}>
        <ul className={`-mx-2 ${columns}`}>
          {candidates.map((drop) => (
            <Row
              key={`${drop.itemId}-${drop.slot}`}
              link={<ItemLink item={`,id=${drop.itemId},ilevel=${itemLevel}`} name={drop.name} icon="medium" />}
              level={itemLevel}
              label={drop.encounter}
            />
          ))}
        </ul>
      </Panel>
    )
  }
  const levels = Object.fromEntries(
    job.character.items.filter((item) => item.source === 'equipped').map((item) => [item.slot, item.itemLevel]),
  )
  return (
    <Panel title="Gear">
      <GearList gear={job.character.gear} levels={levels} columnsClass="sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" />
    </Panel>
  )
}
