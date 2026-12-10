import { randomUUID } from 'node:crypto'
import type { Collection } from 'mongodb'
import type { Character, DroptimizerRequest, Job, JobType, QuickSimResult, SimOptions } from 'shared'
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

export const finishJob = (jobs: Jobs, id: string, result: QuickSimResult) =>
  jobs.updateOne({ _id: id }, { $set: { status: 'done', progress: 100, result, finishedAt: new Date() }, $unset: { stage: '' } })

export const failJob = (jobs: Jobs, id: string, error: string) =>
  jobs.updateOne({ _id: id }, { $set: { status: 'failed', error, finishedAt: new Date() }, $unset: { stage: '' } })
