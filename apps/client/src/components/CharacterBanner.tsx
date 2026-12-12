import type { ReactNode } from 'react'
import type { Job } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { useQuery } from '@tanstack/react-query'
import { getCharacterMedia } from '../api.ts'
import { classColor } from '../classes.ts'
import { wowIcon } from '../wowhead.ts'

export const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-xs text-faint">{label}</dt>
    <dd>{value}</dd>
  </div>
)

// The character's full-body render from Blizzard, or null.
// Exports and armory imports carry region and server; without them there is none.
export const useCharacterRender = (job: Job) => {
  const { region, server } = job.character.fields
  const name = job.character.name
  const { data } = useQuery({
    queryKey: ['media', region, server, name],
    queryFn: () => getCharacterMedia({ region: region ?? '', realm: server ?? '', name }),
    enabled: Boolean(region && server),
    staleTime: Infinity,
    retry: false,
  })
  return data?.render ?? null
}

// The render in the banner, cropped head to knees.
const CharacterRender = ({ job }: { job: Job }) => {
  const render = useCharacterRender(job)
  if (!render) return null
  return (
    // Bleeds into the card's top padding, but stops at the row's bottom so it never covers the facts below.
    <div aria-hidden className="relative -mt-6 hidden h-52 w-80 shrink-0 self-end overflow-hidden lg:block">
      <img
        src={render}
        alt=""
        className="absolute top-[-22%] left-1/2 h-[155%] max-w-none -translate-x-1/2 [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
      />
    </div>
  )
}

type Props = {
  job: Job
  subtitle: string
  facts: { label: string; value: string }[]
  children?: ReactNode // the right side: DPS on a result, progress while running
}

// The banner: who, which sim, under which conditions.
export const CharacterBanner = ({ job, subtitle, facts, children }: Props) => {
  const color = classColor(job.character.className)
  return (
    <header
      className="flex flex-col gap-5 overflow-hidden rounded-xl border border-border p-6"
      // A faint wash of the class color over the card surface.
      style={{ background: `color-mix(in oklab, ${color} 7%, var(--surface))` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={wowIcon(`classicon_${job.character.className}`)}
            alt=""
            className="size-16 rounded-xl"
            // A ring in the class color, with a gap in the surface color.
            style={{ boxShadow: `0 0 0 2px var(--surface), 0 0 0 4px ${color}` }}
          />
          <div className="flex flex-col gap-0.5">
            <p className="text-muted">{jobTypeLabels[job.type]}</p>
            <h1 className="text-3xl font-semibold tracking-tight" style={{ color }}>
              {job.character.name}
            </h1>
            <p className="text-muted">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <CharacterRender job={job} />
          {children}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {facts.map(({ label, value }) => (
          <div key={label} className="rounded-lg bg-bg/60 px-3 py-2">
            <Fact label={label} value={value} />
          </div>
        ))}
      </dl>
    </header>
  )
}
