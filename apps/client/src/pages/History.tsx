import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { JobSummary } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { getJobSummaries } from '../api.ts'
import { classColor } from '../classes.ts'
import { formatNumber } from '../format.ts'
import { readHistory } from '../history.ts'
import { Button, Skeleton } from '../ui.tsx'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const statusText: Record<JobSummary['status'], string> = {
  queued: 'Queued',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

// DPS when done; otherwise the status. A sim the server no longer has was deleted after 30 days.
const Result = ({ summary }: { summary?: JobSummary }) => {
  if (!summary) return <span className="text-faint">Expired</span>
  if (summary.status === 'done' && summary.dps !== undefined) {
    return <span className="font-medium tabular-nums">{formatNumber(summary.dps)}</span>
  }
  return <span className={summary.status === 'failed' ? 'text-danger' : 'text-muted'}>{statusText[summary.status]}</span>
}

export const History = () => {
  const entries = readHistory()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<string[]>([])
  const summaries = useQuery({
    queryKey: ['summaries', entries.map((entry) => entry.id)],
    queryFn: () => getJobSummaries(entries.map((entry) => entry.id)),
    enabled: entries.length > 0,
  })
  const byId = new Map(summaries.data?.map((summary) => [summary.id, summary]))
  // Two picks at most: a third replaces the older one.
  const toggle = (id: string) =>
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-2)))
  // The older sim is A, so the change reads from before to after. History is newest first.
  const [a, b] = [...picked].sort((x, y) => entries.findIndex((e) => e.id === y) - entries.findIndex((e) => e.id === x))

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">History</h1>
          <p className="text-muted">Sims started in this browser, newest first. Tick two finished sims to compare them.</p>
        </div>
        <Button
          disabled={picked.length !== 2}
          onClick={() => void navigate({ to: '/compare', search: { a: a!, b: b! } })}
        >
          Compare {picked.length}/2
        </Button>
      </div>
      {entries.length === 0 ? (
        <p className="text-faint">No sims yet.</p>
      ) : (
        <div className="rounded-xl border border-border bg-surface px-5 py-2">
          <table className="w-full">
            <thead className="text-left text-faint">
              <tr className="border-b border-border-strong">
                <th className="w-10 py-2.5 font-normal">
                  <span className="sr-only">Compare</span>
                </th>
                <th className="py-2.5 font-normal">Character</th>
                <th className="py-2.5 font-normal">Sim</th>
                <th className="py-2.5 text-right font-normal">DPS</th>
                <th className="py-2.5 text-right font-normal">Started</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const summary = byId.get(entry.id)
                const comparable = summary?.status === 'done'
                return (
                  <tr key={entry.id} className="border-b border-border transition-colors last:border-b-0 hover:bg-raised/50">
                    <td className="py-3">
                      <input
                        type="checkbox"
                        aria-label={`Compare ${entry.name}, ${dateFormat.format(new Date(entry.createdAt))}`}
                        disabled={!comparable}
                        checked={picked.includes(entry.id)}
                        onChange={() => toggle(entry.id)}
                        className="size-4 accent-[var(--accent)] disabled:opacity-30"
                      />
                    </td>
                    <td className="py-3">
                      <Link
                        to="/jobs/$jobId"
                        params={{ jobId: entry.id }}
                        className="font-medium hover:underline"
                        style={{ color: entry.className ? classColor(entry.className) : undefined }}
                      >
                        {entry.name}
                      </Link>
                    </td>
                    <td className="py-3 text-muted">{jobTypeLabels[entry.type]}</td>
                    <td className="py-3 text-right">{summaries.data ? <Result summary={summary} /> : <Skeleton className="ml-auto h-4 w-16 rounded-md" />}</td>
                    <td className="py-3 text-right text-muted tabular-nums">{dateFormat.format(new Date(entry.createdAt))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
