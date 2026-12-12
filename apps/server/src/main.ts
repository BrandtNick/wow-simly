import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { MongoClient } from 'mongodb'
import { setupAccess } from './access.ts'
import { parseConfig } from './config.ts'
import { createBlizzard } from './blizzard/client.ts'
import { fetchInstances } from './blizzard/sync.ts'
import { emptyCatalog, loadCatalog, publicCatalog } from './catalog.ts'
import { findEnchantItem, loadEnchantItems, syncEnchantItems, type EnchantItems } from './enchantItems.ts'
import { startCleanup } from './cleanup.ts'
import { startGameDataSync, type Instances } from './gamedata.ts'
import { ensureIndexes, requeueRunning, type JobDoc } from './jobs.ts'
import { startRunner } from './runner.ts'
import { readSimcVersion } from './simc/version.ts'
import { apiError, errorHandler } from './routes/errors.ts'
import { armoryRoutes } from './routes/armory.ts'
import { gamedataRoutes } from './routes/gamedata.ts'
import { mediaRoutes } from './routes/media.ts'
import { healthRoutes } from './routes/health.ts'
import { jobRoutes } from './routes/jobs.ts'
import { settingsRoutes } from './routes/settings.ts'
import type { SettingsCollection } from './settings.ts'

const config = parseConfig(process.env)
// trustProxy: behind nginx-proxy, so request.protocol reflects HTTPS.
// forceCloseConnections: open progress streams must not hold up a shutdown.
const app = Fastify({ logger: true, trustProxy: true, forceCloseConnections: true })
app.setErrorHandler(errorHandler)

const mongo = new MongoClient(config.MONGO_URL, { serverSelectionTimeoutMS: 3000 })
const db = mongo.db()
const jobs = db.collection<JobDoc>('jobs')
const settings: SettingsCollection = db.collection('settings')
const instances: Instances = db.collection('instances')
const enchantItems: EnchantItems = db.collection('enchant_items')
// One listener per open progress stream, plus the runner.
const events = new EventEmitter().setMaxListeners(0)

const simc = await readSimcVersion(config.SIMC_PATH)
const simcTag = config.SIMC_REF.slice(0, 7)
if (!simc) app.log.warn(`simc not runnable at "${config.SIMC_PATH}"`)

await mkdir(config.REPORTS_DIR, { recursive: true })
const catalog = loadCatalog(config.CATALOG_PATH) ?? emptyCatalog
if (catalog === emptyCatalog) app.log.warn(`No SimC catalog at "${config.CATALOG_PATH}": Top Gear has no gem or enchant options`)
await ensureIndexes(jobs)
await requeueRunning(jobs)

await setupAccess(app, config.ACCESS_TOKEN ?? null)
await app.register(healthRoutes({ db, jobs, simc, simcTag }))
await app.register(settingsRoutes({ settings }))
await app.register(gamedataRoutes({ instances }))

const { BLIZZARD_CLIENT_ID: clientId, BLIZZARD_CLIENT_SECRET: clientSecret, BLIZZARD_REGION: region } = config
const apiKey = clientId && clientSecret ? `${clientId}:${clientSecret}` : null
const blizzard = clientId && clientSecret ? createBlizzard({ clientId, clientSecret, region }) : null
await app.register(mediaRoutes({ blizzard }))
app.get('/api/catalog', async () => publicCatalog(catalog, await loadEnchantItems(enchantItems)))
await app.register(armoryRoutes({ simcPath: config.SIMC_PATH, apiKey }))
await app.register(
  jobRoutes({
    jobs,
    instances,
    settings,
    events,
    simcTag,
    reportsDir: config.REPORTS_DIR,
    advanced: config.ACCESS_TOKEN !== undefined,
    catalog,
  }),
)

// In dev the Vite server serves the web app, so there is no build to serve.
if (existsSync(config.CLIENT_DIST)) {
  await app.register(fastifyStatic, { root: config.CLIENT_DIST })
  app.setNotFoundHandler((request, reply) =>
    request.url.startsWith('/api/')
      ? reply.code(404).send(apiError('NOT_FOUND', 'Route not found'))
      : reply.sendFile('index.html'),
  )
}

await app.listen({ host: '0.0.0.0', port: config.PORT })
const runner = startRunner({ jobs, events, config, log: app.log, catalog: publicCatalog(catalog) })

// The runner stops first, while Mongo is still connected.
const shutdown = async () => {
  await runner.stop()
  await app.close()
  await mongo.close()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
startCleanup({ jobs, reportsDir: config.REPORTS_DIR, days: config.RESULTS_TTL_DAYS, log: app.log })

if (blizzard) {
  startGameDataSync({ instances, fetchInstances: () => fetchInstances(blizzard), log: app.log })
  void syncEnchantItems({ collection: enchantItems, enchants: catalog.enchants, find: (enchant) => findEnchantItem(blizzard, enchant), log: app.log })
} else {
  app.log.warn('BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET not set: Droptimizer has no raids or dungeons')
}
