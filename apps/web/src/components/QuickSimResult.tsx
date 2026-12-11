import type { BuffUptime, CharacterStats, Job, OpenerStep, Proc, QuickSimResult as Result, Resource } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { reportUrl } from '../api.ts'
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
import { itemId } from '../wowhead.ts'
import { AbilityTable } from './AbilityTable.tsx'
import { Droptimizer } from './Droptimizer.tsx'
import { ItemLink } from './ItemLink.tsx'
import { StatWeights } from './StatWeights.tsx'
import { TimelineChart } from './TimelineChart.tsx'
import { TopGear } from './TopGear.tsx'

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex flex-col gap-0.5 border-l border-border pl-3 first:border-l-0 first:pl-0">
    <dt className="text-xs text-faint">{label}</dt>
    <dd>{value}</dd>
  </div>
)

const Header = ({ job, result }: { job: Job; result: Result }) => {
  const { player, details } = result
  // Results stored before details existed fall back to the requested options.
  const fight = details ?? job.options
  return (
    <header className="flex flex-col gap-6 border-b border-border pb-6">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-1">
          <p className="text-muted">{jobTypeLabels[job.type]}</p>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: classColor(job.character.className) }}>
            {player.name}
          </h1>
          <p className="text-muted">
            {titleCase(player.race)} {player.spec} · item level {player.itemLevel}
          </p>
        </div>
        <div className="text-right">
          <p className="text-5xl font-semibold tracking-tight">{formatNumber(result.dps)}</p>
          <p className="text-muted">
            DPS <span className="font-mono">± {formatNumber(result.dpsError)}</span>
          </p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-3">
        <Fact label="Fight" value={fight.fightStyle} />
        <Fact label="Length" value={`${formatTime(result.fightLength)} average`} />
        <Fact label="Targets" value={String(fight.targets)} />
        <Fact label="Iterations" value={formatNumber(result.iterations)} />
        {details && <Fact label="Sim time" value={`${formatDecimal(details.elapsedSeconds)} s`} />}
        {details?.gameVersion && <Fact label="Game data" value={details.gameVersion} />}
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

const SectionNav = ({ available }: { available: Set<string> }) => (
  <nav aria-label="Sections" className="flex flex-wrap gap-x-5 gap-y-2 text-muted">
    {sections
      .filter(({ id }) => available.has(id))
      .map(({ id, label }) => (
        <a key={id} href={`#${id}`} className="hover:text-text">
          {label}
        </a>
      ))}
  </nav>
)

const LIST_LIMIT = 12

// A repeated name gets its internal name beside it, so the rows can be told apart.
const RowName = ({ label, name, repeated }: { label: string; name: string; repeated: Set<string> }) => (
  <>
    {displayName(label)}
    {repeated.has(label) && <span className="ml-2 font-mono text-xs text-faint">{name}</span>}
  </>
)

const BuffTable = ({ buffs }: { buffs: BuffUptime[] }) => {
  const { shown, toggle } = useShowAll(buffs, LIST_LIMIT)
  const repeated = repeatedLabels(buffs)
  return (
    <>
      <table className="w-full">
        <thead className="text-faint">
          <tr className="border-b border-border-strong">
            <th className="py-2 pr-3 text-left font-normal">Buff</th>
            <th className="w-24 py-2 pr-3 font-normal" />
            <th className="py-2 text-right font-normal">Uptime</th>
            <th className="py-2 pl-3 text-right font-normal">Starts</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((buff) => (
            <tr key={buff.name} className="border-b border-border last:border-b-0">
              <td className="py-1.5 pr-3">
                <RowName label={buff.label} name={buff.name} repeated={repeated} />
              </td>
              <td className="py-1.5 pr-3">
                <div className="h-1.5 bg-raised">
                  <div className="h-full bg-chart" style={{ width: `${Math.min(buff.uptime, 100)}%` }} />
                </div>
              </td>
              <td className="py-1.5 text-right font-mono tabular-nums">{buff.uptime.toFixed(1)}%</td>
              <td className="py-1.5 pl-3 text-right font-mono text-muted tabular-nums">
                {buff.starts === undefined ? '–' : buff.starts.toFixed(1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {toggle}
    </>
  )
}

const ProcTable = ({ procs }: { procs: Proc[] }) => {
  const { shown, toggle } = useShowAll(procs, LIST_LIMIT)
  return (
    <>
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
            <tr key={proc.name} className="border-b border-border last:border-b-0">
              <td className="py-1.5 pr-3">{proc.name.replace(/\b\w+(_\w+)+\b/g, titleCase)}</td>
              <td className="py-1.5 text-right font-mono tabular-nums">{proc.count.toFixed(1)}</td>
              <td className="py-1.5 pl-3 text-right font-mono text-muted tabular-nums">{proc.interval.toFixed(1)} s</td>
            </tr>
          ))}
        </tbody>
      </table>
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
        <TimelineChart values={resource.timeline} label={titleCase(resource.name)} height={200} />
        <table className="w-full self-start">
          <thead className="text-faint">
            <tr className="border-b border-border-strong">
              <th className="py-2 pr-3 text-left font-normal">Source</th>
              <th className="py-2 text-right font-normal">Gained</th>
              <th className="py-2 pl-3 text-right font-normal">Lost</th>
            </tr>
          </thead>
          <tbody>
            {resource.gains.map((gain) => (
              <tr key={gain.source} className="border-b border-border last:border-b-0">
                <td className="py-1.5 pr-3">{titleCase(gain.source)}</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  {formatNumber(gain.amount)}
                  <span className="text-faint"> {formatPercent(gained > 0 ? gain.amount / gained : 0)}</span>
                </td>
                <td className="py-1.5 pl-3 text-right font-mono text-muted tabular-nums">{formatNumber(gain.overflow)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

const StatsList = ({ stats }: { stats: CharacterStats }) => (
  <dl className="grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-2">
    <dt>{titleCase(stats.primary.name)}</dt>
    <dd className="text-right font-mono tabular-nums">{formatNumber(stats.primary.value)}</dd>
    <dd />
    {stats.secondary.map((stat) => (
      <div key={stat.name} className="contents">
        <dt className="border-t border-border pt-2">{titleCase(stat.name)}</dt>
        <dd className="border-t border-border pt-2 text-right font-mono text-muted tabular-nums">{formatNumber(stat.rating)}</dd>
        <dd className="border-t border-border pt-2 text-right font-mono tabular-nums">{formatPercent(stat.percent)}</dd>
      </div>
    ))}
  </dl>
)

const slotOrder = [
  'head', 'neck', 'shoulder', 'back', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet',
  'finger1', 'finger2', 'trinket1', 'trinket2', 'main_hand', 'off_hand',
]
// Exports and armory imports name two slots differently.
const slotName = (slot: string) => ({ shoulders: 'shoulder', wrists: 'wrist' })[slot] ?? slot

// "abyssal_doomhounds_coreguard,id=1" -> "Abyssal Doomhounds Coreguard"; addon exports leave the name out.
const itemName = (item: string) => {
  const name = item.split(',')[0]
  return name ? titleCase(name) : `Item ${itemId(item)}`
}

const GearList = ({ gear, levels, pieces }: { gear: Record<string, string>; levels: Record<string, number>; pieces: number[] }) => (
  <ul className="grid gap-x-8 sm:grid-cols-2">
    {Object.entries(gear)
      .map(([slot, item]) => ({ slot: slotName(slot), item }))
      .filter(({ slot }) => slotOrder.includes(slot))
      .sort((a, b) => slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot))
      .map(({ slot, item }) => (
        <li key={slot} className="flex items-baseline gap-3 border-b border-border py-1.5">
          <span className="w-8 shrink-0 text-right font-mono text-xs text-faint tabular-nums">{levels[slot] ?? ''}</span>
          <span className="min-w-0 truncate">
            <ItemLink item={item} name={itemName(item)} pieces={pieces} rename />
          </span>
          <span className="ml-auto shrink-0 text-xs text-faint">{titleCase(slot)}</span>
        </li>
      ))}
  </ul>
)

const Opener = ({ steps }: { steps: OpenerStep[] }) => (
  <ol className="grid gap-x-8 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
    {steps.map((step, index) => (
      <li key={index} className="flex gap-3">
        <span className="w-12 shrink-0 text-right font-mono text-faint tabular-nums">{step.time.toFixed(1)}s</span>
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

      {result.droptimizer && <Droptimizer {...result.droptimizer} baseline={result.dps} pieces={pieces} />}
      {result.topGear && <TopGear {...result.topGear} items={job.character.items} />}
      {result.statWeights && <StatWeights {...result.statWeights} />}

      <Panel
        id="timeline"
        title="DPS over time"
        aside={
          spread && (
            <span className="font-mono">
              min {formatCompact(spread.min)} · median {formatCompact(spread.median)} · max {formatCompact(spread.max)}
            </span>
          )
        }
      >
        <TimelineChart values={result.timeline} label="DPS" average={result.dps} />
      </Panel>

      <Panel id="abilities" title="Damage breakdown" aside="Per fight. Rows with › have parts.">
        <AbilityTable abilities={result.abilities} />
      </Panel>

      <div id="buffs" className="grid scroll-mt-20 items-start gap-6 lg:grid-cols-2">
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
        <div id="resources" className="flex scroll-mt-20 flex-col gap-6">
          {resources.map((resource) => (
            <ResourcePanel key={resource.name} resource={resource} />
          ))}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <Panel id="gear" title="Gear" aside="Hover an item for its tooltip">
          <GearList gear={job.character.gear} levels={result.gear ?? {}} pieces={pieces} />
        </Panel>
        {stats && (
          <Panel id="stats" title="Stats in combat">
            <StatsList stats={stats} />
          </Panel>
        )}
      </div>

      {opener.length > 0 && (
        <Panel id="opener" title="Opener" aside="First 20 seconds of one fight">
          <Opener steps={opener} />
        </Panel>
      )}

      <Panel id="details" title="Details">
        <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="SimC" value={`${result.simc.version} (${result.simc.gitRevision.slice(0, 7)})`} />
          {details && <Fact label="Events" value={formatNumber(details.events)} />}
          {details && <Fact label="Target error" value={`${details.targetError}%`} />}
          {spread && <Fact label="DPS std dev" value={formatNumber(spread.stdDev)} />}
        </dl>
        <a
          href={reportUrl(job.id)}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-block text-accent hover:underline"
        >
          Open the full SimC report
        </a>
      </Panel>
    </div>
  )
}
