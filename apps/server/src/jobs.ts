import { randomUUID } from 'node:crypto'
import type { Collection } from 'mongodb'
import type { TopGearSetup } from 'shared/gear'
import type { Character, DroptimizerRequest, Job, JobStatus, JobSummary, JobType, QuickSimResult, SimOptions } from 'shared'
import type { Progress } from './simc/progress.ts'

export type JobDoc = Omit<Job, 'id' | 'createdAt' | 'startedAt' | 'finishedAt'> & {
  _id: string
  createdAt: Date
  startedAt?: Date
  finishedAt?: Date
}

export type Jobs = Collection<JobDoc>

type NewJob = {
  type: JobType
  character: Character
  options: SimOptions
  items: string[]
  drops?: DroptimizerRequest
  input?: string
  topGear?: TopGearSetup
  simcTag: string
}

export const toJob = ({ _id, createdAt, startedAt, finishedAt, ...rest }: JobDoc): Job => ({
  id: _id,
  ...rest,
  createdAt: createdAt.toISOString(),
  startedAt: startedAt?.toISOString(),
  finishedAt: finishedAt?.toISOString(),
})

export const ensureIndexes = (jobs: Jobs) => jobs.createIndex({ status: 1, createdAt: 1 })

export const createJob = async (jobs: Jobs, job: NewJob): Promise<string> => {
  const _id = randomUUID()
  await jobs.insertOne({ _id, status: 'queued', progress: 0, createdAt: new Date(), ...job })
  return _id
}

export const findJob = (jobs: Jobs, id: string) => jobs.findOne({ _id: id })

// Jobs that no longer exist (deleted after RESULTS_TTL_DAYS) are left out.
export const findSummaries = async (jobs: Jobs, ids: string[]): Promise<JobSummary[]> => {
  const found = await jobs
    .find(
      { _id: { $in: ids } },
      { projection: { type: 1, status: 1, 'character.name': 1, 'character.className': 1, 'result.dps': 1, createdAt: 1 } },
    )
    .toArray()
  return found.map((job) => ({
    id: job._id,
    type: job.type,
    status: job.status,
    name: job.character.name,
    className: job.character.className,
    dps: job.result?.dps,
    createdAt: job.createdAt.toISOString(),
  }))
}

// The running sim plus the sims queued before this one.
export const countAhead = (jobs: Jobs, job: JobDoc) =>
  jobs.countDocuments({ $or: [{ status: 'running' }, { status: 'queued', createdAt: { $lt: job.createdAt } }] })

export const countQueued = (jobs: Jobs) => jobs.countDocuments({ status: 'queued' })

export const claimNextJob = (jobs: Jobs) =>
  jobs.findOneAndUpdate(
    { status: 'queued' },
    { $set: { status: 'running', startedAt: new Date(), stage: 'Starting' } },
    { sort: { createdAt: 1 }, returnDocument: 'after' },
  )

// Jobs left running by a crash or restart start over.
export const requeueRunning = (jobs: Jobs) =>
  jobs.updateMany({ status: 'running' }, { $set: { status: 'queued', progress: 0 }, $unset: { stage: '' } })

export const saveProgress = (jobs: Jobs, id: string, { progress, stage }: Progress) =>
  jobs.updateOne({ _id: id }, { $set: { progress, stage } })

// finish, fail and cancel change only jobs still in progress, so a cancel is
// never overwritten. Each returns whether it changed the job.
const end = async (jobs: Jobs, id: string, statuses: JobStatus[], set: Partial<JobDoc>) =>
  (
    await jobs.updateOne(
      { _id: id, status: { $in: statuses } },
      { $set: { ...set, finishedAt: new Date() }, $unset: { stage: '' } },
    )
  ).modifiedCount > 0

export const finishJob = (jobs: Jobs, id: string, result: QuickSimResult) =>
  end(jobs, id, ['running'], { status: 'done', progress: 100, result })

export const failJob = (jobs: Jobs, id: string, error: string) => end(jobs, id, ['running'], { status: 'failed', error })

export const cancelJob = (jobs: Jobs, id: string) => end(jobs, id, ['queued', 'running'], { status: 'cancelled' })
