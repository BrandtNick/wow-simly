import type { EventEmitter } from 'node:events'
import { createReadStream } from 'node:fs'
import { access } from 'node:fs/promises'
import type { FastifyInstance } from 'fastify'
import {
  CreateJobBody,
  difficultyLabels,
  dungeonDifficulties,
  ParseBody,
  raidDifficulties,
  type Character,
  type Difficulty,
  type DroptimizerRequest,
  type JobEvent,
  type ParseResult,
} from 'shared'
import {
  countSingleChecks,
  countTopGear,
  defaultTopGearSetup,
  expandItems,
  maxCombos,
  maxSingleChecks,
  type GearItem,
  type TopGearSetup,
} from 'shared/gear'
import { z } from 'zod'
import { consumableError, withItemData, type ServerCatalog } from '../catalog.ts'
import { findInstance, type Instances } from '../gamedata.ts'
import { cancelJob, countAhead, createJob, findJob, findSummaries, toJob, type Jobs } from '../jobs.ts'
import { reportPath } from '../runner.ts'
import { parseAddonString } from '../simc/addon.ts'
import { checkAdvanced } from '../simc/advanced.ts'
import { dropCandidates } from '../simc/droptimizer.ts'
import { getSettings, type SettingsCollection } from '../settings.ts'
import { apiError } from './errors.ts'

type Deps = {
  jobs: Jobs
  instances: Instances
  settings: SettingsCollection
  events: EventEmitter
  simcTag: string
  reportsDir: string
  advanced: boolean // Advanced mode is on (the server has an access token)
  catalog: ServerCatalog
}

const JobParams = z.object({ id: z.uuid() })
// History asks for the sims started in one browser, newest 50 at most.
const SummaryQuery = z.object({ ids: z.string().transform((ids) => ids.split(',')).pipe(z.array(z.uuid()).max(50)) })

const PING_EVERY_MS = 20_000

const notFound = apiError('NOT_FOUND', 'Sim not found')

const topGearError = (gear: GearItem[], items: string[], setup: TopGearSetup) => {
  const combos = countTopGear(gear, new Set(items), setup)
  if (combos < 2 && !setup.minItemLevel) return 'Pick at least one item, gem or enchant to try'
  // Above maxCombos Smart Top Gear checks each change alone; that count has its own limit.
  const singles = combos > maxCombos ? countSingleChecks(gear, new Set(items), setup) : 0
  if (singles > maxSingleChecks) return `${singles} changes to check is too many (max ${maxSingleChecks}). Pick fewer.`
  return null
}

// gear: the character's items with Top Gear's copies (upgrades, sockets, tier).
type Selection =
  | { error: string }
  | { items: string[]; drops?: DroptimizerRequest; input?: string; topGear?: TopGearSetup; gear?: GearItem[] }

export const jobRoutes = ({ jobs, instances, settings, events, simcTag, reportsDir, advanced, catalog }: Deps) => async (app: FastifyInstance) => {
  const droptimizerSelection = async (character: Character, drops: CreateJobBody['drops']): Promise<Selection> => {
    if (!drops) return { error: 'Pick a raid or dungeon' }
    const instance = await findInstance(instances, drops.instanceId)
    if (!instance) return { error: 'Unknown raid or dungeon. Game data may not be synced yet.' }
    const allowed: readonly Difficulty[] = instance.kind === 'raid' ? raidDifficulties : dungeonDifficulties
    if (!allowed.includes(drops.difficulty)) {
      return { error: `${difficultyLabels[drops.difficulty]} does not apply to ${instance.name}` }
    }
    const candidates = dropCandidates(character, instance)
    if (candidates.length === 0) return { error: `No drops from ${instance.name} fit ${character.name}` }
    const { itemLevels } = await getSettings(settings)
    const itemLevel = itemLevels[drops.difficulty]
    return { items: [], drops: { instance: instance.name, difficulty: drops.difficulty, itemLevel, candidates } }
  }

  // Raw input runs only behind an access token.
  const advancedSelection = (text: string): Selection => {
    if (!advanced) return { error: 'Advanced mode needs an ACCESS_TOKEN on the server' }
    const errors = checkAdvanced(text)
    return errors.length > 0 ? { error: errors.join('\n') } : { items: [], input: text }
  }

  const selection = async (body: CreateJobBody, character: Character): Promise<Selection> => {
    if (body.type === 'droptimizer') return droptimizerSelection(character, body.drops)
    if (body.type === 'advanced') return advancedSelection(body.text)
    if (body.type !== 'topgear') return { items: [] }
    const items = body.items ?? []
    const setup = body.topGear ?? defaultTopGearSetup
    const gear = expandItems(character.items, setup, catalog, character.className)
    const error = topGearError(gear, items, setup)
    return error ? { error } : { items, topGear: setup, gear }
  }

  app.post('/api/parse', async (request, reply) => {
    const outcome = parseAddonString(ParseBody.parse(request.body).text)
    if (!outcome.ok) return reply.code(400).send(apiError('INVALID_SIMC', outcome.error))
    return { character: withItemData(catalog, outcome.character), warnings: outcome.warnings } satisfies ParseResult
  })

  app.post('/api/jobs', async (request, reply) => {
    const body = CreateJobBody.parse(request.body)
    const unavailable = consumableError(catalog, body.options)
    if (unavailable) return reply.code(400).send(apiError('INVALID_SELECTION', unavailable))
    const outcome = parseAddonString(body.text)
    if (!outcome.ok) return reply.code(400).send(apiError('INVALID_SIMC', outcome.error))
    const character = withItemData(catalog, outcome.character)
    const selected = await selection(body, character)
    if ('error' in selected) return reply.code(400).send(apiError('INVALID_SELECTION', selected.error))
    const { gear, ...choice } = selected
    const simmed = gear ? { ...character, items: gear } : character
    const id = await createJob(jobs, { type: body.type, character: simmed, options: body.options, ...choice, simcTag })
    events.emit('queued')
    return reply.code(201).send({ id })
  })

  app.get('/api/jobs', async (request) => findSummaries(jobs, SummaryQuery.parse(request.query).ids))

  app.get('/api/jobs/:id', async (request, reply) => {
    const job = await findJob(jobs, JobParams.parse(request.params).id)
    if (!job) return reply.code(404).send(notFound)
    return job.status === 'queued' ? { ...toJob(job), ahead: await countAhead(jobs, job) } : toJob(job)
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
    const status = job?.status ?? 'failed'
    if (status !== 'queued' && status !== 'running') return onEvent({ type: 'done', status })
    send({ type: 'progress', progress: job?.progress ?? 0, stage: job?.stage ?? 'Queued' })
  })

  // Cancels a queued or running sim; the runner kills simc if it is running.
  app.delete('/api/jobs/:id', async (request, reply) => {
    const { id } = JobParams.parse(request.params)
    if (!(await cancelJob(jobs, id))) {
      return (await findJob(jobs, id))
        ? reply.code(409).send(apiError('CONFLICT', 'The sim has already finished'))
        : reply.code(404).send(notFound)
    }
    events.emit('cancel', id)
    events.emit(`job:${id}`, { type: 'done', status: 'cancelled' } satisfies JobEvent)
    return reply.code(204).send()
  })

  app.get('/api/jobs/:id/report', async (request, reply) => {
    const path = reportPath(reportsDir, JobParams.parse(request.params).id)
    const exists = await access(path).then(() => true, () => false)
    if (!exists) return reply.code(404).send(apiError('NOT_FOUND', 'Report not found'))
    return reply.type('text/html').send(createReadStream(path))
  })
}
