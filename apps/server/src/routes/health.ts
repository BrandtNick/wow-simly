import type { FastifyInstance } from 'fastify'
import type { Db } from 'mongodb'
import type { SimcVersion } from '../simc/version.ts'

type Deps = { db: Db; simc: SimcVersion | null; simcTag: string }

const pingMongo = (db: Db) =>
  db.command({ ping: 1 }).then(
    () => 'ok' as const,
    () => 'down' as const,
  )

export const healthRoutes = ({ db, simc, simcTag }: Deps) => async (app: FastifyInstance) => {
  app.get('/api/health', async (_request, reply) => {
    const mongo = await pingMongo(db)
    const ok = mongo === 'ok' && simc !== null
    return reply.code(ok ? 200 : 503).send({
      status: ok ? 'ok' : 'degraded',
      mongo,
      simc: simc && { ...simc, tag: simcTag },
    })
  })
}
