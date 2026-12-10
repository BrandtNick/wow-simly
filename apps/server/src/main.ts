import { existsSync } from 'node:fs'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { MongoClient } from 'mongodb'
import { parseConfig } from './config.ts'
import { readSimcVersion } from './simc/version.ts'
import { healthRoutes } from './routes/health.ts'

const config = parseConfig(process.env)
const app = Fastify({ logger: true })

// The driver connects lazily, so the server starts even while Mongo is still booting.
const mongo = new MongoClient(config.MONGO_URL, { serverSelectionTimeoutMS: 3000 })
const simc = await readSimcVersion(config.SIMC_PATH)
if (!simc) app.log.warn(`simc not runnable at "${config.SIMC_PATH}"`)

await app.register(healthRoutes({ db: mongo.db(), simc, simcTag: config.SIMC_TAG }))

// In dev the Vite server serves the web app, so there is no build to serve.
if (existsSync(config.WEB_DIST)) {
  await app.register(fastifyStatic, { root: config.WEB_DIST })
  app.setNotFoundHandler((request, reply) =>
    request.url.startsWith('/api/')
      ? reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Route not found' } })
      : reply.sendFile('index.html'),
  )
}

const shutdown = async () => {
  await app.close()
  await mongo.close()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)

await app.listen({ host: '0.0.0.0', port: config.PORT })
