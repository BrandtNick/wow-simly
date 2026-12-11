import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import type { Job as JobData, JobEvent } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { cancelJob, getJob, jobEventsUrl } from '../api.ts'
import { classColor } from '../classes.ts'
import { QuickSimResult } from '../components/QuickSimResult.tsx'
import { Button, ErrorText, Panel } from '../ui.tsx'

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
      <Button variant="danger" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
        {cancel.isPending ? 'Cancelling…' : 'Cancel sim'}
      </Button>
      {cancel.isError && <ErrorText>{cancel.error.message}</ErrorText>}
    </div>
  )
}

const queueText = (ahead: number) =>
  ahead === 0 ? 'Starting soon' : `Waiting in queue: ${ahead} ${ahead === 1 ? 'sim' : 'sims'} ahead`

const JobTitle = ({ job }: { job: JobData }) => (
  <h1 className="text-xl font-semibold tracking-tight">
    <span style={{ color: classColor(job.character.className) }}>{job.character.name}</span>
    <span className="text-muted"> · {jobTypeLabels[job.type]}</span>
  </h1>
)

const Progress = ({ job }: { job: JobData }) => (
  <div className="flex max-w-2xl flex-col gap-6">
    <JobTitle job={job} />
    <Panel>
      <div className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <p>{job.status === 'queued' ? queueText(job.ahead ?? 0) : (job.stage ?? 'Starting')}</p>
          <p className="font-mono tabular-nums text-muted">{job.progress}%</p>
        </div>
        <div
          role="progressbar"
          aria-valuenow={job.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 bg-raised"
        >
          <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
        </div>
        <CancelButton jobId={job.id} />
      </div>
    </Panel>
  </div>
)

const Ended = ({ job, title, children }: { job: JobData; title: string; children?: React.ReactNode }) => (
  <div className="flex max-w-2xl flex-col gap-6">
    <JobTitle job={job} />
    <Panel title={title}>
      <div className="flex flex-col gap-4">
        {children}
        <Link to="/" className="text-accent hover:underline">
          Start a new sim
        </Link>
      </div>
    </Panel>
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

  if (error) return <ErrorText>{error.message}</ErrorText>
  if (!job) return <p className="text-muted">Loading…</p>
  if (job.status === 'failed') {
    return (
      <Ended job={job} title="The sim failed">
        <pre className="whitespace-pre-wrap border-l-2 border-danger pl-3 font-mono text-xs text-muted">{job.error}</pre>
      </Ended>
    )
  }
  if (job.status === 'cancelled') return <Ended job={job} title="The sim was cancelled" />
  if (job.status === 'done' && job.result) return <QuickSimResult job={job} result={job.result} />
  return <Progress job={job} />
}
