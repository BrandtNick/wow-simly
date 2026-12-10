import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import type { Job as JobData, JobEvent } from 'shared'
import { cancelJob, getJob, jobEventsUrl } from '../api.ts'
import { QuickSimResult } from '../components/QuickSimResult.tsx'

const isActive = (job?: JobData) => job?.status === 'queued' || job?.status === 'running'

// Streams progress into the Query cache; the page only reads useQuery.
const useJobEvents = (jobId: string, active: boolean) => {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!active) return
    const source = new EventSource(jobEventsUrl(jobId))
    source.onmessage = (message) => {
      const event: JobEvent = JSON.parse(message.data)
      if (event.type === 'progress') {
        queryClient.setQueryData<JobData>(['job', jobId], (job) =>
          job && { ...job, status: 'running', progress: event.progress, stage: event.stage },
        )
      } else {
        source.close()
        void queryClient.invalidateQueries({ queryKey: ['job', jobId] })
      }
    }
    return () => source.close()
  }, [jobId, active, queryClient])
}

const CancelButton = ({ jobId }: { jobId: string }) => {
  const queryClient = useQueryClient()
  const cancel = useMutation({
    mutationFn: () => cancelJob(jobId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['job', jobId] }),
  })
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={cancel.isPending}
        onClick={() => cancel.mutate()}
        className="rounded-md border border-border px-4 py-2 text-muted hover:border-red-400 hover:text-red-400 disabled:opacity-40"
      >
        {cancel.isPending ? 'Cancelling…' : 'Cancel'}
      </button>
      {cancel.isError && <p className="text-red-400">{cancel.error.message}</p>}
    </div>
  )
}

const queueText = (ahead: number) =>
  ahead === 0 ? 'Starting soon' : `Waiting in queue: ${ahead} ${ahead === 1 ? 'sim' : 'sims'} ahead`

const Progress = ({ job }: { job: JobData }) => (
  <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-6">
    <p>
      Simming <span className="text-accent">{job.character.name}</span>…
    </p>
    <div className="h-2 overflow-hidden rounded-full bg-bg">
      <div
        className="h-full bg-accent shadow-[0_0_12px_var(--accent)] transition-[width] duration-300"
        style={{ width: `${job.progress}%` }}
      />
    </div>
    <p className="text-muted">
      {job.status === 'queued' ? queueText(job.ahead ?? 0) : `${job.stage ?? 'Starting'} · ${job.progress}%`}
    </p>
    <CancelButton jobId={job.id} />
  </div>
)

const Cancelled = () => (
  <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-6">
    <p className="font-semibold">The sim was cancelled</p>
    <Link to="/" className="text-accent">
      Back to Quick Sim
    </Link>
  </div>
)

const Failed = ({ job }: { job: JobData }) => (
  <div className="flex flex-col gap-3 rounded-lg border border-red-900 bg-surface p-6">
    <p className="font-semibold text-red-400">The sim failed</p>
    <pre className="whitespace-pre-wrap text-xs text-muted">{job.error}</pre>
    <Link to="/" className="text-accent">
      Back to Quick Sim
    </Link>
  </div>
)

export const Job = () => {
  const { jobId } = useParams({ from: '/jobs/$jobId' })
  const { data: job, error } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => getJob(jobId),
    // No events arrive while queued, so the queue position is polled.
    refetchInterval: (query) => (query.state.data?.status === 'queued' ? 5000 : false),
  })
  useJobEvents(jobId, isActive(job))

  if (error) return <p className="text-red-400">{error.message}</p>
  if (!job) return <p className="text-muted">Loading…</p>
  if (job.status === 'failed') return <Failed job={job} />
  if (job.status === 'cancelled') return <Cancelled />
  if (job.status === 'done' && job.result) return <QuickSimResult job={job} result={job.result} />
  return <Progress job={job} />
}
