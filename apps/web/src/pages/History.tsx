import { Link } from '@tanstack/react-router'
import { jobTypeLabels } from 'shared/options'
import { readHistory } from '../history.ts'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const History = () => {
  const entries = readHistory()
  if (entries.length === 0) return <p className="text-muted">No sims yet. Sims you start in this browser show up here.</p>

  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
      {entries.map((entry) => (
        <li key={entry.id}>
          <Link
            to="/jobs/$jobId"
            params={{ jobId: entry.id }}
            className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-bg"
          >
            <span>
              <span className="text-accent">{entry.name}</span> · {jobTypeLabels[entry.type]}
            </span>
            <span className="text-muted">{dateFormat.format(new Date(entry.createdAt))}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
