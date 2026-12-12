import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import type { Job } from 'shared'
import { isActive, jobTypeLabels } from 'shared/options'
import { formatCompact, formatTime, plural } from '../format.ts'
import { Button, Panel } from '../ui.tsx'

const steps = ['Queued', 'Simulating', 'Done'] as const

// Remaining time is only guessed once there is enough progress to go on.
const MIN_PROGRESS_FOR_ESTIMATE = 5

const queueText = (ahead: number) =>
  ahead === 0 ? 'Starting soon' : `Waiting in queue: ${ahead} ${plural(ahead, 'sim')} ahead`

// The current time, updated every second.
const useNow = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// When the sim started: from the server, or when this page first saw it running.
const useStartedAt = (job: Job) => {
  const seen = useRef<number | null>(null)
  if (job.status === 'running' && seen.current === null) seen.current = Date.now()
  return job.startedAt ? Date.parse(job.startedAt) : seen.current
}

const Steps = ({ current }: { current: number }) => (
  <ol className="flex items-center gap-3">
    {steps.map((step, index) => {
      const done = index < current
      const active = index === current
      return (
        <li key={step} className={`flex items-center gap-3 ${index > 0 ? 'flex-1' : ''}`}>
          {index > 0 && <span aria-hidden className={`h-px min-w-6 flex-1 ${done || active ? 'bg-accent' : 'bg-border-strong'}`} />}
          <span className="flex items-center gap-2">
            <span
              className={`grid size-7 place-items-center rounded-full text-sm font-semibold ${
                done ? 'bg-accent text-accent-ink' : active ? 'border-2 border-accent text-accent' : 'border border-border-strong text-faint'
              }`}
            >
              {done ? <Check aria-hidden className="size-4" strokeWidth={3} /> : index + 1}
            </span>
            <span className={active ? 'font-medium' : done ? 'text-muted' : 'text-faint'}>{step}</span>
          </span>
        </li>
      )
    })}
  </ol>
)

// Asks once for permission; the job page then notifies when a sim ends in a background tab.
const NotifyButton = () => {
  const supported = typeof Notification !== 'undefined'
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied')
  if (permission === 'granted') return <p className="text-muted">You will get a notification when it is done.</p>
  if (permission === 'denied') return null
  return (
    <Button variant="secondary" onClick={() => void Notification.requestPermission().then(setPermission)}>
      Notify me when done
    </Button>
  )
}

export const JobProgress = ({ job, cancel }: { job: Job; cancel: React.ReactNode }) => {
  const now = useNow()
  const startedAt = useStartedAt(job)
  const running = job.status === 'running'
  const elapsed = running && startedAt ? (now - startedAt) / 1000 : 0
  const remaining =
    running && job.progress >= MIN_PROGRESS_FOR_ESTIMATE ? (elapsed * (100 - job.progress)) / job.progress : null
  return (
    <Panel>
      <div className="flex flex-col gap-6">
        <Steps current={running ? 1 : 0} />
        <div className="flex flex-col gap-2">
          <div className="flex items-end justify-between gap-4">
            <p className="text-xl">{running ? (job.stage ?? 'Starting') : queueText(job.ahead ?? 0)}</p>
            <p className="font-display text-4xl font-semibold tracking-tight tabular-nums">{job.progress}%</p>
          </div>
          <div
            role="progressbar"
            aria-valuenow={job.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-3 overflow-hidden rounded-full bg-raised"
          >
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
          </div>
          {running && (
            <p className="text-muted tabular-nums">
              {formatTime(elapsed)} elapsed
              {remaining !== null && ` · about ${formatTime(remaining)} left`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {cancel}
          <NotifyButton />
        </div>
      </div>
    </Panel>
  )
}

// What the browser tab says about a sim: its DPS, progress or state.
const jobTitle = (job: Job) => {
  const name = job.character.name
  if (job.status === 'done' && job.result) return `${formatCompact(job.result.dps)} DPS · ${name}`
  if (job.status === 'running') return `${job.progress}% · ${name}`
  if (job.status === 'queued') return `Queued · ${name}`
  return `${jobTypeLabels[job.type]} · ${name}`
}

// The browser tab shows progress, so a sim can run in a background tab.
export const useJobTitle = (job?: Job) => {
  useEffect(() => {
    if (!job) return
    const original = document.title
    document.title = jobTitle(job)
    return () => {
      document.title = original
    }
  }, [job])
}

// A desktop notification when the sim ends while the page is in a background tab.
export const useFinishNotification = (job?: Job) => {
  const wasActive = useRef(false)
  useEffect(() => {
    if (!job) return
    const active = isActive(job.status)
    const ended = wasActive.current && !active
    wasActive.current = active
    if (!ended || !document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const body = job.result ? `${formatCompact(job.result.dps)} DPS` : `The sim ${job.status}`
    const notification = new Notification(`${job.character.name} · ${jobTypeLabels[job.type]}`, { body })
    notification.onclick = () => window.focus()
  }, [job])
}
