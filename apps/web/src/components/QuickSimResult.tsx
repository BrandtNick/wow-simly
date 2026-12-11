import { useEffect, useState } from 'react'
import type { BuffUptime, CharacterStats, Job, OpenerStep, Proc, QuickSimResult as Result, Resource } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { useQuery } from '@tanstack/react-query'
import { getCharacterMedia, reportUrl } from '../api.ts'
import { classColor } from '../classes.ts'
import {
  displayName,
  formatCompact,
  formatDecimal,
  formatNumber,
  formatPercent,
  formatTime,
  repeatedLabels,
  titleCase,
} from '../format.ts'
import { Panel, useShowAll } from '../ui.tsx'
import { itemId, wowIcon } from '../wowhead.ts'
import { AbilityTable } from './AbilityTable.tsx'
import { Droptimizer } from './Droptimizer.tsx'
import { GearList } from './GearList.tsx'
import { ShareCard } from './ShareCard.tsx'
import { SpellLink } from './ItemLink.tsx'
import { StatWeights } from './StatWeights.tsx'
import { TimelineChart } from './TimelineChart.tsx'
import { TopGear } from './TopGear.tsx'

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-xs text-faint">{label}</dt>
    <dd>{value}</dd>
  </div>
)

// The banner: who, how much, and under which conditions.
// The character's full-body render from Blizzard, cropped head to knees.
// Exports and armory imports carry region and server; without them there is none.
const CharacterRender = ({ job }: { job: Job }) => {
  const { region, server } = job.character.fields
  const name = job.character.name
  const { data } = useQuery({
    queryKey: ['media', region, server, name],
    queryFn: () => getCharacterMedia({ region: region ?? '', realm: server ?? '', name }),
    enabled: Boolean(region && server),
    staleTime: Infinity,
    retry: false,
  })
  if (!data?.render) return null
  return (
    <div aria-hidden className="relative -my-6 hidden h-52 w-80 shrink-0 self-end overflow-hidden lg:block">
      <img
        src={data.render}
        alt=""
        className="absolute top-[-22%] left-1/2 h-[155%] max-w-none -translate-x-1/2 [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
      />
    </div>
  )
}

const Header = ({ job, result }: { job: Job; result: Result }) => {
  const { player, details } = result
  // Results stored before details existed fall back to the requested options.
  const fight = details ?? job.options
  const color = classColor(job.character.className)
  const facts = [
    { label: 'Fight', value: fight.fightStyle },
    { label: 'Length', value: `${formatTime(result.fightLength)} avg` },
    { label: 'Targets', value: String(fight.targets) },
    { label: 'Iterations', value: formatNumber(result.iterations) },
    ...(details ? [{ label: 'Sim time', value: `${formatDecimal(details.elapsedSeconds)} s` }] : []),
    ...(details?.gameVersion ? [{ label: 'Game data', value: details.gameVersion }] : []),
  ]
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
              {player.name}
            </h1>
            <p className="text-muted">
              {titleCase(player.race)} {player.spec} · item level {player.itemLevel}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <CharacterRender job={job} />
          <div className="text-right">
            <p className="text-6xl font-semibold tracking-tight">{formatNumber(result.dps)}</p>
            <p className="text-muted">
              DPS <span className="tabular-nums">± {formatNumber(result.dpsError)}</span>
            </p>
            <div className="mt-3">
              <ShareCard job={job} result={result} />
            </div>
          </div>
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

const sections = [
  { id: 'timeline', label: 'Timeline' },
  { id: 'abilities', label: 'Abilities' },
  { id: 'buffs', label: 'Buffs' },
  { id: 'resources', label: 'Resources' },
  { id: 'gear', label: 'Gear' },
  { id: 'stats', label: 'Stats' },
  { id: 'opener', label: 'Opener' },
  { id: 'details', label: 'Details' },
]

// Below the sticky header and section links.
const SECTION_OFFSET_PX = 140

// The section whose top is closest above the sticky bars. Closest, not last:
// the side column's sections start high up the page, beside the main ones.
const useActiveSection = (ids: string[]) => {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const passed = ids
        .map((id) => ({ id, top: document.getElementById(id)?.getBoundingClientRect().top ?? Infinity }))
        .filter(({ top }) => top <= SECTION_OFFSET_PX)
        .sort((a, b) => b.top - a.top)
      setActive(passed[0]?.id ?? ids[0])
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(update)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [ids.join()])
  return active
}

// Stays under the top bar while scrolling, with the current section highlighted.
const SectionNav = ({ available }: { available: Set<string> }) => {
  const shown = sections.filter(({ id }) => available.has(id))
  const active = useActiveSection(shown.map(({ id }) => id))
  return (
    <nav
      aria-label="Sections"
      className="sticky top-16 z-10 -mx-4 flex gap-1 overflow-x-auto border-b border-border bg-bg/90 px-4 py-2 whitespace-nowrap text-muted backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
    >
      {shown.map(({ id, label }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={id === active ? 'location' : undefined}
          className="rounded-lg px-3 py-1.5 transition-colors hover:bg-raised hover:text-text aria-[current]:bg-raised aria-[current]:text-text"
        >
          {label}
        </a>
      ))}
    </nav>
  )
}

const LIST_LIMIT = 12

// A repeated name gets its internal name beside it, so the rows can be told apart.
const RowName = ({ buff, repeated }: { buff: BuffUptime; repeated: Set<string> }) => (
  <>
    <SpellLink spellId={buff.spellId} name={displayName(buff.label)} icon="small" />
    {repeated.has(buff.label) && <span className="ml-2 hidden font-mono text-xs text-faint sm:inline">{buff.name}</span>}
  </>
)

const BuffTable = ({ buffs }: { buffs: BuffUptime[] }) => {
  const { shown, toggle } = useShowAll(buffs, LIST_LIMIT)
  const repeated = repeatedLabels(buffs)
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-faint">
            <tr className="border-b border-border-strong">
              <th className="py-2 pr-3 text-left font-normal">Buff</th>
              <th className="hidden w-24 py-2 pr-3 font-normal sm:table-cell" />
              <th className="py-2 text-right font-normal">Uptime</th>
              <th className="py-2 pl-3 text-right font-normal">Starts</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((buff) => (
              <tr key={buff.name} className="border-b border-border transition-colors last:border-b-0 hover:bg-raised/50">
                <td className="py-1.5 pr-3">
                  <RowName buff={buff} repeated={repeated} />
                </td>
                <td className="hidden py-1.5 pr-3 sm:table-cell">
                  <div className="h-1.5 rounded-full bg-raised">
                    <div className="h-full rounded-full bg-chart" style={{ width: `${Math.min(buff.uptime, 100)}%` }} />
                  </div>
                </td>
                <td className="py-1.5 text-right tabular-nums">{buff.uptime.toFixed(1)}%</td>
                <td className="py-1.5 pl-3 text-right text-muted tabular-nums">
                  {buff.starts === undefined ? '–' : buff.starts.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {toggle}
    </>
  )
}

const ProcTable = ({ procs }: { procs: Proc[] }) => {
  const { shown, toggle } = useShowAll(procs, LIST_LIMIT)
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-faint">
            <tr className="border-b border-border-strong">
              <th className="py-2 pr-3 text-left font-normal">Proc</th>
              <th className="py-2 text-right font-normal">Count</th>
              <th className="py-2 pl-3 text-right font-normal">Every</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((proc) => (
              <tr key={proc.name} className="border-b border-border transition-colors last:border-b-0 hover:bg-raised/50">
                <td className="py-1.5 pr-3">{proc.name.replace(/\b\w+(_\w+)+\b/g, titleCase)}</td>
                <td className="py-1.5 text-right tabular-nums">{proc.count.toFixed(1)}</td>
                <td className="py-1.5 pl-3 text-right text-muted tabular-nums">{proc.interval.toFixed(1)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {toggle}
    </>
  )
}

const ResourcePanel = ({ resource }: { resource: Resource }) => {
  const gained = resource.gains.reduce((sum, gain) => sum + gain.amount, 0)
  return (
    <Panel
      title={titleCase(resource.name)}
      aside={`${formatPercent(resource.overflow)} of gains lost to the cap`}
    >
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <TimelineChart values={resource.timeline} label={titleCase(resource.name)} height={240} />
        <div className="self-start overflow-x-auto">
          <table className="w-full">
            <thead className="text-faint">
              <tr className="border-b border-border-strong">
                <th className="py-2 pr-3 text-left font-normal">Source</th>
                <th className="py-2 text-right font-normal">Gained</th>
                <th className="py-2 pl-3 text-right font-normal">Lost</th>
              </tr>
            </thead>
            <tbody>
              {resource.gains.map((gain) => (
                <tr key={gain.source} className="border-b border-border transition-colors last:border-b-0 hover:bg-raised/50">
                  <td className="py-1.5 pr-3">{titleCase(gain.source)}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {formatNumber(gain.amount)}
                    <span className="text-faint"> {formatPercent(gained > 0 ? gain.amount / gained : 0)}</span>
                  </td>
                  <td className="py-1.5 pl-3 text-right text-muted tabular-nums">{formatNumber(gain.overflow)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  )
}

const StatsList = ({ stats }: { stats: CharacterStats }) => (
  <dl className="grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-2">
    <dt>{titleCase(stats.primary.name)}</dt>
    <dd className="text-right tabular-nums">{formatNumber(stats.primary.value)}</dd>
    <dd />
    {stats.secondary.map((stat) => (
      <div key={stat.name} className="contents">
        <dt className="border-t border-border pt-2">{titleCase(stat.name)}</dt>
        <dd className="border-t border-border pt-2 text-right text-muted tabular-nums">{formatNumber(stat.rating)}</dd>
        <dd className="border-t border-border pt-2 text-right tabular-nums">{formatPercent(stat.percent)}</dd>
      </div>
    ))}
  </dl>
)

const Opener = ({ steps }: { steps: OpenerStep[] }) => (
  <ol className="grid gap-x-8 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
    {steps.map((step, index) => (
      <li key={index} className="flex gap-3">
        <span className="w-12 shrink-0 text-right text-faint tabular-nums">{step.time.toFixed(1)}s</span>
        <span className={step.name === 'wait' ? 'text-faint' : undefined}>{displayName(step.label)}</span>
      </li>
    ))}
  </ol>
)

export const QuickSimResult = ({ job, result }: { job: Job; result: Result }) => {
  const { spread, procs = [], resources = [], stats, opener = [], details } = result
  const pieces = Object.values(job.character.gear).map(itemId)
  const available = new Set(
    [
      'timeline',
      'abilities',
      'buffs',
      resources.length > 0 && 'resources',
      'gear',
      stats && 'stats',
      opener.length > 0 && 'opener',
      'details',
    ].filter((id): id is string => typeof id === 'string'),
  )
  return (
    <div className="flex flex-col gap-6">
      <Header job={job} result={result} />
      <SectionNav available={available} />

      {/* The side column needs a wide screen; below that everything stacks full width. */}
      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {result.droptimizer && <Droptimizer {...result.droptimizer} baseline={result.dps} pieces={pieces} />}
          {result.topGear && <TopGear {...result.topGear} items={job.character.items} />}
          {result.statWeights && <StatWeights {...result.statWeights} />}

          <Panel
            id="timeline"
            title="DPS over time"
            aside={
              spread && (
                <span className="tabular-nums">
                  min {formatCompact(spread.min)} · median {formatCompact(spread.median)} · max{' '}
                  {formatCompact(spread.max)}
                </span>
              )
            }
          >
            <TimelineChart values={result.timeline} label="DPS" average={result.dps} height={320} />
          </Panel>

          <Panel id="abilities" title="Damage breakdown" aside="Per fight. Rows with › have parts.">
            <AbilityTable abilities={result.abilities} />
          </Panel>

          <div id="buffs" className="grid scroll-mt-32 items-start gap-6 lg:grid-cols-2">
            <Panel title="Buffs">
              <BuffTable buffs={result.buffs} />
            </Panel>
            {procs.length > 0 && (
              <Panel title="Procs">
                <ProcTable procs={procs} />
              </Panel>
            )}
          </div>

          {resources.length > 0 && (
            <div id="resources" className="flex scroll-mt-32 flex-col gap-6">
              {resources.map((resource) => (
                <ResourcePanel key={resource.name} resource={resource} />
              ))}
            </div>
          )}

          {opener.length > 0 && (
            <Panel id="opener" title="Opener" aside="First 20 seconds of one fight">
              <Opener steps={opener} />
            </Panel>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <Panel id="gear" title="Gear" aside="Hover for tooltips">
            <GearList gear={job.character.gear} levels={result.gear ?? {}} columnsClass="sm:grid-cols-2 2xl:grid-cols-1" />
          </Panel>
          {stats && (
            <Panel id="stats" title="Stats in combat">
              <StatsList stats={stats} />
            </Panel>
          )}
          <Panel id="details" title="Details">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
              <Fact label="SimC" value={`${result.simc.version} (${result.simc.gitRevision.slice(0, 7)})`} />
              {details && <Fact label="Events" value={formatNumber(details.events)} />}
              {details && <Fact label="Target error" value={`${details.targetError}%`} />}
              {spread && <Fact label="DPS std dev" value={formatNumber(spread.stdDev)} />}
            </dl>
            <a href={reportUrl(job.id)} target="_blank" rel="noreferrer" className="mt-4 inline-block text-accent hover:underline">
              Open the full SimC report
            </a>
          </Panel>
        </aside>
      </div>
    </div>
  )
}
