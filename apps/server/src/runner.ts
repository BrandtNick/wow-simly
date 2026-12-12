import type { Catalog } from 'shared'
import type { EventEmitter } from 'node:events'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyBaseLogger } from 'fastify'
import type { JobEvent } from 'shared'
import type { Config } from './config.ts'
import { claimNextJob, failJob, finishJob, saveProgress, type JobDoc, type Jobs } from './jobs.ts'
import { parseProgress, type Progress } from './simc/progress.ts'
import { runSimc } from './simc/run.ts'
import { mapLimit } from './limit.ts'
import { simulate, type CheckAll, type Sim, type Stage } from './simulate.ts'

type Deps = { jobs: Jobs; events: EventEmitter; config: Config; log: FastifyBaseLogger; catalog: Catalog }

const SAVE_PROGRESS_EVERY_MS = 1000
// Abort reason when the server stops: the job stays running and is requeued on start.
const SHUTDOWN = 'shutdown'

export const reportPath = (reportsDir: string, jobId: string) => join(reportsDir, `${jobId}.html`)

// In a parallel profileset run the baseline is a small part of the work.
// Other runs report progress over all their steps already.
const BASELINE_SHARE = 10

const runProgress = ({ progress, stage }: Progress, parallel = false) => {
  if (!parallel) return progress
  if (stage.startsWith('Profilesets')) return BASELINE_SHARE + (progress * (100 - BASELINE_SHARE)) / 100
  return (progress * BASELINE_SHARE) / 100
}

// Maps one simc run's progress into its share of the job's progress bar.
const toJobProgress = (progress: Progress, { label, from = 0, to = 100, parallel }: Stage): Progress => ({
  progress: Math.floor(from + ((to - from) * runProgress(progress, parallel)) / 100),
  stage: label ? `${label}: ${progress.stage}` : progress.stage,
})

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500)

const runJob = async ({ jobs, events, config, catalog }: Deps, job: JobDoc, signal: AbortSignal) => {
  const emit = (event: JobEvent) => events.emit(`job:${job._id}`, event)
  const dir = await mkdtemp(join(tmpdir(), 'sim-'))
  let lastProgress = -1
  let savedAt = 0

  const report = (progress: Progress) => {
    if (progress.progress === lastProgress) return
    lastProgress = progress.progress
    emit({ type: 'progress', ...progress })
    if (Date.now() - savedAt > SAVE_PROGRESS_EVERY_MS) {
      savedAt = Date.now()
      // Best effort: a lost save only delays the progress shown after a reload.
      saveProgress(jobs, job._id, progress).catch(() => {})
    }
  }

  const sim: Sim = async (profile, stage) => {
    await writeFile(join(dir, 'input.simc'), profile)
    const outcome = await runSimc({
      simcPath: config.SIMC_PATH,
      cwd: dir,
      args: ['input.simc', 'json2=out.json', ...(stage.html ? ['html=report.html'] : []), `threads=${config.SIMC_THREADS}`],
      timeoutMs: config.SIMC_TIMEOUT_SEC * 1000,
      signal,
      onOutput: (text) => {
        const progress = parseProgress(text, stage.profilesets)
        if (progress) report(toJobProgress(progress, stage))
      },
    })
    if (!outcome.ok) throw new Error(outcome.error)
    return JSON.parse(await readFile(join(dir, 'out.json'), 'utf8')) as unknown
  }

  const checkAll: CheckAll = (profiles) =>
    mapLimit(
      profiles.map((profile, i) => ({ profile, file: `check-${i}.simc` })),
      config.SIMC_THREADS,
      async ({ profile, file }) => {
        await writeFile(join(dir, file), profile)
        const outcome = await runSimc({
          simcPath: config.SIMC_PATH,
          cwd: dir,
          args: [file, 'iterations=1', 'threads=1'],
          timeoutMs: config.SIMC_TIMEOUT_SEC * 1000,
          signal,
          onOutput: () => {},
        })
        return outcome.ok
      },
    )

  try {
    const result = await simulate(job, { sim, checkAll }, catalog)
    await copyFile(join(dir, 'report.html'), reportPath(config.REPORTS_DIR, job._id))
    if (await finishJob(jobs, job._id, result)) emit({ type: 'done', status: 'done' })
  } catch (error) {
    if (signal.reason === SHUTDOWN) return
    // A cancelled job is already marked and announced by the cancel route.
    if (await failJob(jobs, job._id, errorMessage(error))) emit({ type: 'done', status: 'failed' })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// Runs one sim at a time: simc already uses every thread it is given.
export const startRunner = (deps: Deps) => {
  let running: Promise<void> | null = null
  let stopped = false
  let current: { id: string; controller: AbortController } | null = null
  deps.events.on('cancel', (id: string) => {
    if (current?.id === id) current.controller.abort()
  })

  const next = () => (stopped ? null : claimNextJob(deps.jobs))
  const loop = async () => {
    try {
      for (let job = await next(); job; job = await next()) {
        deps.log.info({ jobId: job._id }, 'sim started')
        current = { id: job._id, controller: new AbortController() }
        await runJob(deps, job, current.controller.signal)
        current = null
        deps.log.info({ jobId: job._id }, 'sim finished')
      }
    } catch (error) {
      deps.log.error(error, 'runner failed')
    }
  }
  const runQueued = () => {
    running ??= loop().finally(() => {
      running = null
    })
  }
  deps.events.on('queued', runQueued)
  runQueued()

  // Kills the running sim and waits for it to unwind.
  const stop = async () => {
    stopped = true
    current?.controller.abort(SHUTDOWN)
    await running
  }
  return { stop }
}
