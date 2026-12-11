import { useQuery } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import type { Ability, Job, QuickSimResult } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { getJob } from '../api.ts'
import { classColor } from '../classes.ts'
import { DeltaBar } from '../components/DeltaBar.tsx'
import { ItemLink, SpellLink } from '../components/ItemLink.tsx'
import { displayName, formatNumber, formatPercent, titleCase } from '../format.ts'
import { ErrorText, Panel, Skeleton } from '../ui.tsx'

type Done = Job & { result: QuickSimResult }

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const signed = (value: number, format = formatNumber) => `${value >= 0 ? '+' : '−'}${format(Math.abs(value))}`
const changeClass = (delta: number) => (delta > 0 ? 'text-accent' : delta < 0 ? 'text-muted' : 'text-faint')

const SimCard = ({ job, label }: { job: Done; label: string }) => (
  <Link
    to="/jobs/$jobId"
    params={{ jobId: job.id }}
    className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong"
  >
    <span className="text-sm text-faint">{label}</span>
    <span className="text-lg font-semibold" style={{ color: classColor(job.character.className) }}>
      {job.character.name}
    </span>
    <span className="text-muted">
      {jobTypeLabels[job.type]} · {dateFormat.format(new Date(job.createdAt))}
    </span>
    <span className="mt-2 font-display text-4xl font-semibold tracking-tight">{formatNumber(job.result.dps)}</span>
  </Link>
)

// Abilities by name across both sims, largest first.
const abilityRows = (a: Ability[], b: Ability[]) => {
  const names = [...new Set([...a, ...b].map((ability) => ability.name))]
  return names
    .map((name) => {
      const left = a.find((ability) => ability.name === name)
      const right = b.find((ability) => ability.name === name)
      return { name, label: (left ?? right)!.label, spellId: (left ?? right)!.spellId, a: left?.dps ?? 0, b: right?.dps ?? 0 }
    })
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b))
}

const gearSlot = (slot: string) => ({ shoulders: 'shoulder', wrists: 'wrist' })[slot] ?? slot

// Slots whose item string differs between the two characters.
const gearChanges = (a: Done, b: Done) => {
  const left = Object.fromEntries(Object.entries(a.character.gear).map(([slot, item]) => [gearSlot(slot), item]))
  const right = Object.fromEntries(Object.entries(b.character.gear).map(([slot, item]) => [gearSlot(slot), item]))
  return [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter((slot) => left[slot] !== right[slot] && slot !== 'shirt' && slot !== 'tabard')
    .map((slot) => ({ slot, a: left[slot], b: right[slot] }))
}

const GearCell = ({ item, level }: { item?: string; level?: number }) =>
  item ? (
    <span className="flex items-center gap-2">
      <span className="w-8 text-right text-sm text-faint tabular-nums">{level ?? ''}</span>
      <ItemLink item={item} name={titleCase(item.split(',')[0] || 'Item')} icon="small" rename />
    </span>
  ) : (
    <span className="text-faint">Empty</span>
  )

const Comparison = ({ a, b }: { a: Done; b: Done }) => {
  const delta = b.result.dps - a.result.dps
  const rows = abilityRows(a.result.abilities, b.result.abilities)
  const maxChange = Math.max(...rows.map((row) => Math.abs(row.b - row.a)))
  const gear = gearChanges(a, b)
  const stats = a.result.stats && b.result.stats ? { a: a.result.stats, b: b.result.stats } : null
  return (
    <div className="flex flex-col gap-6">
      <div className="grid items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <SimCard job={a} label="A" />
        <div className="text-center">
          <p className={`text-3xl font-semibold tabular-nums ${changeClass(delta)}`}>{signed(delta)}</p>
          <p className="text-muted tabular-nums">{signed(delta / a.result.dps, formatPercent)} DPS from A to B</p>
        </div>
        <SimCard job={b} label="B" />
      </div>

      <Panel title="Damage by ability" aside="DPS in A and B, and the change">
        <div className="-mx-5 -mb-5 overflow-x-auto">
          <table className="w-full">
            <thead className="text-faint">
              <tr className="border-b border-border-strong">
                <th className="py-2 pl-5 text-left font-normal">Ability</th>
                <th className="px-3 py-2 text-right font-normal">A</th>
                <th className="px-3 py-2 text-right font-normal">B</th>
                <th className="hidden w-48 px-3 py-2 font-normal sm:table-cell" />
                <th className="py-2 pr-5 pl-3 text-right font-normal">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-b border-border transition-colors last:border-b-0 hover:bg-raised/50">
                  <td className="py-2.5 pl-5">
                    <SpellLink spellId={row.spellId} name={displayName(row.label)} icon="small" />
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(row.a)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(row.b)}</td>
                  <td className="hidden px-3 py-2.5 sm:table-cell">
                    <DeltaBar delta={row.b - row.a} max={maxChange} />
                  </td>
                  <td className={`py-2.5 pr-5 pl-3 text-right tabular-nums ${changeClass(row.b - row.a)}`}>
                    {signed(row.b - row.a)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel
          title="Gear differences"
          aside={gear.length === 0 ? 'Same gear' : gear.length === 1 ? '1 slot differs' : `${gear.length} slots differ`}
        >
          {gear.length === 0 ? (
            <p className="text-faint">Both sims used the same items.</p>
          ) : (
            <table className="w-full">
              <thead className="text-left text-faint">
                <tr className="border-b border-border-strong">
                  <th className="py-2 font-normal">Slot</th>
                  <th className="py-2 font-normal">A</th>
                  <th className="py-2 font-normal">B</th>
                </tr>
              </thead>
              <tbody>
                {gear.map(({ slot, a: left, b: right }) => (
                  <tr key={slot} className="border-b border-border last:border-b-0">
                    <td className="py-2 pr-3 text-muted">{titleCase(slot)}</td>
                    <td className="py-2 pr-3">
                      <GearCell item={left} level={a.result.gear?.[slot]} />
                    </td>
                    <td className="py-2">
                      <GearCell item={right} level={b.result.gear?.[slot]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        {stats && (
          <Panel title="Stats in combat">
            <table className="w-full">
              <thead className="text-faint">
                <tr className="border-b border-border-strong">
                  <th className="py-2 text-left font-normal">Stat</th>
                  <th className="py-2 text-right font-normal">A</th>
                  <th className="py-2 text-right font-normal">B</th>
                  <th className="py-2 text-right font-normal">Change</th>
                </tr>
              </thead>
              <tbody>
                {stats.a.secondary.map((stat, index) => {
                  const other = stats.b.secondary[index]!
                  const change = other.rating - stat.rating
                  return (
                    <tr key={stat.name} className="border-b border-border last:border-b-0">
                      <td className="py-2">{titleCase(stat.name)}</td>
                      <td className="py-2 text-right tabular-nums">
                        {formatNumber(stat.rating)} <span className="text-faint">{formatPercent(stat.percent)}</span>
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {formatNumber(other.rating)} <span className="text-faint">{formatPercent(other.percent)}</span>
                      </td>
                      <td className={`py-2 text-right tabular-nums ${changeClass(change)}`}>{signed(change)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Panel>
        )}
      </div>
    </div>
  )
}

const useDoneJob = (id: string) => useQuery({ queryKey: ['job', id], queryFn: () => getJob(id), enabled: id !== '' })

export const Compare = () => {
  const { a, b } = useSearch({ from: '/compare' })
  const left = useDoneJob(a)
  const right = useDoneJob(b)
  const error = left.error ?? right.error
  const done = (job?: Job): job is Done => job?.status === 'done' && job.result !== undefined
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Compare sims</h1>
        <p className="text-muted">A is the older sim, B the newer: changes read from A to B.</p>
        <Link to="/history" className="text-accent hover:underline">
          Back to History
        </Link>
      </div>
      {error && <ErrorText>{error.message}</ErrorText>}
      {!error && (!left.data || !right.data) && (
        <div role="status" aria-label="Loading the sims" className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      )}
      {left.data && right.data && (done(left.data) && done(right.data) ? (
        <Comparison a={left.data} b={right.data} />
      ) : (
        <ErrorText>Both sims need to be finished to compare them.</ErrorText>
      ))}
    </div>
  )
}
