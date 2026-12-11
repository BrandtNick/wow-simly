import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Link, useParams } from '@tanstack/react-router'
import type { Job as JobData, JobEvent } from 'shared'
import { jobTypeLabels } from 'shared/options'
import { cancelJob, getJob, jobEventsUrl } from '../api.ts'
import { classColor, classLabels } from '../classes.ts'
import { CharacterBanner } from '../components/CharacterBanner.tsx'
import { JobContents } from '../components/JobContents.tsx'
import { JobProgress, useFinishNotification, useJobTitle } from '../components/JobProgress.tsx'
import { QuickSimResult } from '../components/QuickSimResult.tsx'
import { formatDecimal, titleCase } from '../format.ts'
import { Button, ErrorText, Panel, Skeleton } from '../ui.tsx'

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
    onSuccess: () => toast('Sim cancelled'),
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

const JobTitle = ({ job }: { job: JobData }) => (
  <h1 className="text-2xl font-semibold tracking-tight">
    <span style={{ color: classColor(job.character.className) }}>{job.character.name}</span>
    <span className="text-muted"> · {jobTypeLabels[job.type]}</span>
  </h1>
)

// While it runs: who and what, the progress, then what is being simmed.
const Progress = ({ job }: { job: JobData }) => {
  const { level, race, spec, className } = job.character
  const facts = [
    { label: 'Fight', value: job.options.fightStyle },
    { label: 'Length', value: `${formatDecimal(job.options.maxTime / 60)} min` },
    { label: 'Targets', value: String(job.options.targets) },
    { label: 'Target error', value: `${job.options.targetError}%` },
  ]
  return (
    <div className="flex flex-col gap-6">
      <CharacterBanner
        job={job}
        subtitle={`${level} ${titleCase(race)} ${titleCase(spec)} ${classLabels[className] ?? titleCase(className)}`}
        facts={facts}
      />
      <JobProgress job={job} cancel={<CancelButton jobId={job.id} />} />
      <JobContents job={job} />
    </div>
  )
}

const Ended = ({ job, title, children }: { job: JobData; title: string; children: React.ReactNode }) => (
  <div className="flex max-w-2xl flex-col gap-6">
    <JobTitle job={job} />
    <Panel title={title}>{children}</Panel>
  </div>
)

// The setup is remembered in this browser, so the sim page links back to it.
const BackLink = () => (
  <Link to="/" className="flex w-fit items-center gap-1.5 text-muted transition-colors hover:text-text">
    <ArrowLeft size={16} aria-hidden /> Back to setup
  </Link>
)

const JobBody = ({ job }: { job: JobData }) => {
  if (job.status === 'failed') {
    return (
      <Ended job={job} title="The sim failed">
        <pre className="whitespace-pre-wrap border-l-2 border-danger pl-3 font-mono text-xs text-muted">{job.error}</pre>
      </Ended>
    )
  }
  if (job.status === 'cancelled') {
    return (
      <Ended job={job} title="The sim was cancelled">
        <p className="text-muted">Go back to the setup to change it or run it again.</p>
      </Ended>
    )
  }
  if (job.status === 'done' && job.result) return <QuickSimResult job={job} result={job.result} />
  return <Progress job={job} />
}

export const Job = () => {
  const { jobId } = useParams({ from: '/jobs/$jobId' })
  const { data: job, error } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => getJob(jobId),
    // No events arrive while queued, so the queue position is polled.
    refetchInterval: (query) => (query.state.data?.status === 'queued' ? 5000 : false),
  })
  useJobEvents(jobId, isActive(job))
  useJobTitle(job)
  useFinishNotification(job)

  if (error) return <ErrorText>{error.message}</ErrorText>
  if (!job) {
    return (
      <div role="status" aria-label="Loading the sim" className="flex flex-col gap-6">
        <Skeleton className="h-48" />
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_26rem]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      <JobBody job={job} />
    </div>
  )
}
