import type { EventEmitter } from 'node:events'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyBaseLogger } from 'fastify'
import type { JobEvent } from 'shared'
import type { Config } from './config.ts'
import { claimNextJob, failJob, finishJob, saveProgress, type JobDoc, type Jobs } from './jobs.ts'
import { buildProfile } from './simc/profile.ts'
import { parseProgress } from './simc/progress.ts'
import { parseQuickSimResult } from './simc/result.ts'
import { runSimc } from './simc/run.ts'
import { parseStatWeights } from './simc/statweights.ts'

type Deps = { jobs: Jobs; events: EventEmitter; config: Config; log: FastifyBaseLogger }

const SAVE_PROGRESS_EVERY_MS = 1000

export const reportPath = (reportsDir: string, jobId: string) => join(reportsDir, `${jobId}.html`)

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 500)

const runJob = async ({ jobs, events, config }: Deps, job: JobDoc) => {
  const emit = (event: JobEvent) => events.emit(`job:${job._id}`, event)
  const dir = await mkdtemp(join(tmpdir(), 'sim-'))
  let lastProgress = -1
  let savedAt = 0

  const onOutput = (text: string) => {
    const progress = parseProgress(text)
    if (!progress || progress.progress === lastProgress) return
    lastProgress = progress.progress
    emit({ type: 'progress', ...progress })
    if (Date.now() - savedAt > SAVE_PROGRESS_EVERY_MS) {
      savedAt = Date.now()
      void saveProgress(jobs, job._id, progress)
    }
  }

  try {
    await writeFile(join(dir, 'input.simc'), buildProfile(job.character, job.options, job.type))
    const outcome = await runSimc({
      simcPath: config.SIMC_PATH,
      cwd: dir,
      args: ['input.simc', 'json2=out.json', 'html=report.html', `threads=${config.SIMC_THREADS}`],
      timeoutMs: config.SIMC_TIMEOUT_SEC * 1000,
      onOutput,
    })
    if (!outcome.ok) throw new Error(outcome.error)

    const json2: unknown = JSON.parse(await readFile(join(dir, 'out.json'), 'utf8'))
    const result = {
      ...parseQuickSimResult(json2),
      ...(job.type === 'statweights' && { statWeights: parseStatWeights(json2, job.character) }),
    }
    await copyFile(join(dir, 'report.html'), reportPath(config.REPORTS_DIR, job._id))
    await finishJob(jobs, job._id, result)
    emit({ type: 'done', status: 'done' })
  } catch (error) {
    await failJob(jobs, job._id, errorMessage(error))
    emit({ type: 'done', status: 'failed' })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// Runs one sim at a time: simc already uses every thread it is given.
export const startRunner = (deps: Deps) => {
  let busy = false
  const runQueued = async () => {
    if (busy) return
    busy = true
    try {
      for (let job = await claimNextJob(deps.jobs); job; job = await claimNextJob(deps.jobs)) {
        deps.log.info({ jobId: job._id }, 'sim started')
        await runJob(deps, job)
        deps.log.info({ jobId: job._id }, 'sim finished')
      }
    } catch (error) {
      deps.log.error(error, 'runner failed')
    } finally {
      busy = false
    }
  }
  deps.events.on('queued', runQueued)
  void runQueued()
}
