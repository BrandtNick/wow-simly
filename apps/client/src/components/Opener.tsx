import type { OpenerStep } from 'shared'
import { displayName } from '../format.ts'
import { SpellLink } from './ItemLink.tsx'

const seconds = (time: number) => `${time.toFixed(1)}s`

// SimC's helper actions (no spell id) get a plain tile with their first letter.
const Icon = ({ step }: { step: OpenerStep }) =>
  step.spellId ? (
    <SpellLink spellId={step.spellId} name="" icon="medium" />
  ) : (
    <span aria-hidden className="grid size-11 place-items-center rounded-md bg-raised font-display text-faint">
      {displayName(step.label).charAt(0)}
    </span>
  )

// The casts as a strip of icons in order: the rotation at a glance, a tooltip on each.
const Ribbon = ({ casts }: { casts: OpenerStep[] }) => (
  <ol aria-label="Casts in order" className="flex gap-1.5 overflow-x-auto pb-2">
    {casts.map((step, index) => (
      <li key={index} className="flex shrink-0 flex-col items-center gap-1" title={`${seconds(step.time)} ${displayName(step.label)}`}>
        <Icon step={step} />
        <span className="text-xs text-faint tabular-nums">{step.time.toFixed(1)}</span>
      </li>
    ))}
  </ol>
)

// How full the main resource is after a cast.
const ResourceBar = ({ resource }: { resource: NonNullable<OpenerStep['resource']> }) => (
  <span className="flex items-center justify-end gap-2">
    {resource.max > 0 && (
      <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-raised">
        <span className="block h-full rounded-full bg-chart" style={{ width: `${Math.min(resource.value / resource.max, 1) * 100}%` }} />
      </span>
    )}
    <span className="w-8 text-right text-sm tabular-nums">{Math.round(resource.value)}</span>
  </span>
)

// One cast per row, read top to bottom (down the first column, then the second).
const CastList = ({ steps }: { steps: OpenerStep[] }) => (
  <ol className="gap-10 lg:columns-2">
    {steps.map((step, index) =>
      step.name === 'wait' ? (
        <li key={index} className="break-inside-avoid border-b border-border py-1.5 pl-[4.5rem] text-sm text-faint italic">
          {step.label}
        </li>
      ) : (
        <li key={index} className="grid break-inside-avoid grid-cols-[3.5rem_1fr_auto] items-center gap-x-4 border-b border-border py-1.5">
          <span className="text-right text-faint tabular-nums">{seconds(step.time)}</span>
          <span className="min-w-0 truncate">
            {step.spellId ? <SpellLink spellId={step.spellId} name={displayName(step.label)} /> : displayName(step.label)}
          </span>
          {step.resource ? <ResourceBar resource={step.resource} /> : <span />}
        </li>
      ),
    )}
  </ol>
)

export const Opener = ({ steps }: { steps: OpenerStep[] }) => (
  <div className="flex flex-col gap-5">
    <Ribbon casts={steps.filter((step) => step.name !== 'wait')} />
    <CastList steps={steps} />
  </div>
)
