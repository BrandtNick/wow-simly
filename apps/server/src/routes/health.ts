import type { FastifyInstance } from 'fastify'
import type { Db } from 'mongodb'
import type { Health } from 'shared'
import { countQueued, type Jobs } from '../jobs.ts'
import type { SimcVersion } from '../simc/version.ts'

type Deps = { db: Db; jobs: Jobs; simc: SimcVersion | null; simcTag: string }

const pingMongo = (db: Db) =>
  db.command({ ping: 1 }).then(
    () => 'ok' as const,
    () => 'down' as const,
  )

export const healthRoutes = ({ db, jobs, simc, simcTag }: Deps) => async (app: FastifyInstance) => {
  app.get('/api/health', async (_request, reply) => {
    const mongo = await pingMongo(db)
    const ok = mongo === 'ok' && simc !== null
    return reply.code(ok ? 200 : 503).send({
      status: ok ? 'ok' : 'degraded',
      mongo,
      simc: simc && { ...simc, tag: simcTag },
      queue: mongo === 'ok' ? await countQueued(jobs) : 0,
    } satisfies Health)
  })
}
