import { Link } from '@tanstack/react-router'
import { jobTypeLabels } from 'shared/options'
import { classColor } from '../classes.ts'
import { readHistory } from '../history.ts'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const History = () => {
  const entries = readHistory()
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">History</h1>
        <p className="text-muted">Sims started in this browser, newest first.</p>
      </div>
      {entries.length === 0 ? (
        <p className="text-faint">No sims yet.</p>
      ) : (
        <table className="w-full max-w-3xl">
          <thead className="text-left text-faint">
            <tr className="border-b border-border-strong">
              <th className="py-2 font-normal">Character</th>
              <th className="py-2 font-normal">Sim</th>
              <th className="py-2 text-right font-normal">Started</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-b border-border hover:bg-surface">
                <td className="py-2.5">
                  <Link
                    to="/jobs/$jobId"
                    params={{ jobId: entry.id }}
                    className="font-medium hover:underline"
                    style={{ color: entry.className ? classColor(entry.className) : undefined }}
                  >
                    {entry.name}
                  </Link>
                </td>
                <td className="py-2.5 text-muted">{jobTypeLabels[entry.type]}</td>
                <td className="py-2.5 text-right text-muted tabular-nums">{dateFormat.format(new Date(entry.createdAt))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
