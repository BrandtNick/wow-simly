import type { EventEmitter } from 'node:events'
import { createReadStream } from 'node:fs'
import { access } from 'node:fs/promises'
import type { FastifyInstance } from 'fastify'
import { CreateJobBody, ParseBody, type Character, type JobEvent, type ParseResult } from 'shared'
import { countCombos, maxCombos } from 'shared/gear'
import { z } from 'zod'
import { createJob, findJob, toJob, type Jobs } from '../jobs.ts'
import { reportPath } from '../runner.ts'
import { parseAddonString } from '../simc/addon.ts'
import { apiError } from './errors.ts'

type Deps = { jobs: Jobs; events: EventEmitter; simcTag: string; reportsDir: string }

const JobParams = z.object({ id: z.uuid() })

const PING_EVERY_MS = 20_000

const notFound = apiError('NOT_FOUND', 'Sim not found')

const topGearError = (character: Character, items: string[]) => {
  const combos = countCombos(character.items, new Set(items))
  if (combos < 2) return 'Pick at least one item from your bags or vault'
  if (combos > maxCombos) return `${combos} combinations is too many (max ${maxCombos}). Pick fewer items.`
  return null
}

export const jobRoutes = ({ jobs, events, simcTag, reportsDir }: Deps) => async (app: FastifyInstance) => {
  app.post('/api/parse', async (request, reply) => {
    const outcome = parseAddonString(ParseBody.parse(request.body).text)
    if (!outcome.ok) return reply.code(400).send(apiError('INVALID_SIMC', outcome.error))
    return { character: outcome.character, warnings: outcome.warnings } satisfies ParseResult
  })

  app.post('/api/jobs', async (request, reply) => {
    const body = CreateJobBody.parse(request.body)
    const outcome = parseAddonString(body.text)
    if (!outcome.ok) return reply.code(400).send(apiError('INVALID_SIMC', outcome.error))
    const { character } = outcome
    const items = body.type === 'topgear' ? body.items : []
    const selectionError = body.type === 'topgear' && topGearError(character, items)
    if (selectionError) return reply.code(400).send(apiError('INVALID_SELECTION', selectionError))
    const id = await createJob(jobs, { type: body.type, character, options: body.options, items, simcTag })
    events.emit('queued')
    return reply.code(201).send({ id })
  })

  app.get('/api/jobs/:id', async (request, reply) => {
    const job = await findJob(jobs, JobParams.parse(request.params).id)
    return job ? toJob(job) : reply.code(404).send(notFound)
  })

  // Server-Sent Events: progress while the sim runs, then one "done" event.
  app.get('/api/jobs/:id/events', async (request, reply) => {
    const { id } = JobParams.parse(request.params)
    if (!(await findJob(jobs, id))) return reply.code(404).send(notFound)

    const channel = `job:${id}`
    const send = (event: JobEvent) => reply.raw.write(`data: ${JSON.stringify(event)}\n\n`)
    const onEvent = (event: JobEvent) => {
      send(event)
      if (event.type === 'done') reply.raw.end()
    }

    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // nginx-proxy must not buffer the stream
    })
    // Keeps nginx's idle timeout from closing quiet streams.
    const ping = setInterval(() => reply.raw.write(': ping\n\n'), PING_EVERY_MS)
    reply.raw.on('close', () => {
      clearInterval(ping)
      events.off(channel, onEvent)
    })

    // Subscribe first, then read the current state, so no update falls in between.
    events.on(channel, onEvent)
    const job = await findJob(jobs, id)
    if (!job || job.status === 'done' || job.status === 'failed') {
      return onEvent({ type: 'done', status: job?.status === 'done' ? 'done' : 'failed' })
    }
    send({ type: 'progress', progress: job.progress, stage: job.stage ?? 'Queued' })
  })

  app.get('/api/jobs/:id/report', async (request, reply) => {
    const path = reportPath(reportsDir, JobParams.parse(request.params).id)
    const exists = await access(path).then(() => true, () => false)
    if (!exists) return reply.code(404).send(apiError('NOT_FOUND', 'Report not found'))
    return reply.type('text/html').send(createReadStream(path))
  })
}
