import type { Job } from 'shared'
import { canonicalSlot } from 'shared/gear'
import { itemId, wowIcon } from '../wowhead.ts'
import { useCharacterRender } from './CharacterBanner.tsx'
import { itemName, slotLabel } from './GearList.tsx'
import { ItemLink } from './ItemLink.tsx'

// Laid out like the in-game character pane: armor down both sides, weapons below.
const leftSlots = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist']
const rightSlots = ['hands', 'waist', 'legs', 'feet', 'finger1', 'finger2', 'trinket1', 'trinket2']

type Side = 'left' | 'right'
type SlotProps = { slot: string; item?: string; level?: number; pieces: number[]; side: Side }

// One slot: the framed icon toward the outside, the name and item level toward the render.
const Slot = ({ slot, item, level, pieces, side }: SlotProps) => {
  const right = side === 'right'
  return (
    <li className={`flex min-w-0 flex-col gap-0.5 ${right ? 'md:items-end md:text-right' : ''}`}>
      {item ? (
        <ItemLink
          item={item}
          name={itemName(item)}
          pieces={pieces}
          icon="medium"
          rename
          className={`flex min-w-0 items-center gap-2 hover:underline [&>span:last-child]:truncate ${right ? 'md:flex-row-reverse' : ''}`}
        />
      ) : (
        <span className="text-faint">Empty</span>
      )}
      <span className={`text-xs text-faint tabular-nums ${right ? 'md:pr-[3.25rem]' : 'pl-[3.25rem]'}`}>
        {level ? `${level} · ` : ''}
        {slotLabel(slot)}
      </span>
    </li>
  )
}

export const CharacterSheet = ({ job, levels }: { job: Job; levels: Record<string, number> }) => {
  const render = useCharacterRender(job)
  // Exports and armory imports name two slots differently; both maps use one name.
  const bySlot = <T,>(entries: Record<string, T>) =>
    Object.fromEntries(Object.entries(entries).map(([slot, value]) => [canonicalSlot(slot), value]))
  const gear = bySlot(job.character.gear)
  const levelOf = bySlot(levels)
  const pieces = Object.values(gear).map(itemId)
  const slot = (name: string, side: Side) => (
    <Slot key={name} slot={name} item={gear[name]} level={levelOf[name]} pieces={pieces} side={side} />
  )
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-x-4 gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(12rem,20rem)_minmax(0,1fr)]">
        <ul className="flex flex-col gap-4">{leftSlots.map((name) => slot(name, 'left'))}</ul>
        <div
          aria-hidden
          // Soft edges all round, so the crop never ends on a hard line.
          className="relative hidden min-h-96 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent),linear-gradient(to_bottom,black_85%,transparent)] [mask-composite:intersect] md:block"
        >
          {render ? (
            // Blizzard's render has wide empty margins: scale it up and crop to the character.
            <img src={render} alt="" className="absolute top-1/2 left-1/2 h-[120%] max-w-none -translate-1/2" />
          ) : (
            <img src={wowIcon(`classicon_${job.character.className}`)} alt="" className="absolute top-1/2 left-1/2 size-24 -translate-1/2 rounded-2xl opacity-30" />
          )}
        </div>
        <ul className="flex flex-col gap-4">{rightSlots.map((name) => slot(name, 'right'))}</ul>
      </div>
      <ul className="grid gap-3 border-t border-border pt-4 md:grid-cols-2">
        {/* With an off hand the two icons meet in the middle. */}
        {slot('main_hand', gear.off_hand ? 'right' : 'left')}
        {gear.off_hand && slot('off_hand', 'left')}
      </ul>
    </div>
  )
}
