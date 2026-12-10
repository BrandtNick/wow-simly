import { rm } from 'node:fs/promises'
import type { FastifyBaseLogger } from 'fastify'
import type { JobStatus } from 'shared'
import type { Jobs } from './jobs.ts'
import { reportPath } from './runner.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const finished: JobStatus[] = ['done', 'failed', 'cancelled']

type CleanupDeps = { jobs: Jobs; reportsDir: string; days: number; log: FastifyBaseLogger }

// Deletes finished jobs older than `days`, with their reports. Returns how many.
export const deleteOldJobs = async ({ jobs, reportsDir, days }: Omit<CleanupDeps, 'log'>, now = Date.now()) => {
  const filter = { status: { $in: finished }, createdAt: { $lt: new Date(now - days * DAY_MS) } }
  const old = await jobs.find(filter, { projection: { _id: 1 } }).toArray()
  await Promise.all(old.map(({ _id }) => rm(reportPath(reportsDir, _id), { force: true })))
  await jobs.deleteMany({ _id: { $in: old.map(({ _id }) => _id) } })
  return old.length
}

// Runs at start, then daily.
export const startCleanup = ({ log, ...deps }: CleanupDeps) => {
  const cleanup = async () => {
    try {
      const deleted = await deleteOldJobs(deps)
      if (deleted > 0) log.info({ deleted }, 'old results deleted')
    } catch (error) {
      log.error(error, 'result cleanup failed')
    }
  }
  void cleanup()
  setInterval(cleanup, DAY_MS).unref()
}
