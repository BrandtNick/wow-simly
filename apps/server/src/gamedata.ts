import type { FastifyBaseLogger } from 'fastify'
import type { Collection } from 'mongodb'
import type { Instance, InstanceSummary } from 'shared'

// Raids and dungeons with their bosses and drops, cached from the Blizzard API.
type InstanceDoc = Omit<Instance, 'id'> & { _id: number; syncedAt: Date }
export type Instances = Collection<InstanceDoc>

export const listInstances = async (instances: Instances): Promise<InstanceSummary[]> => {
  const docs = await instances.find({}, { projection: { encounters: 0 } }).sort({ kind: -1, name: 1 }).toArray()
  return docs.map(({ _id, name, kind }) => ({ id: _id, name, kind }))
}

export const findInstance = async (instances: Instances, id: number): Promise<Instance | null> => {
  const doc = await instances.findOne({ _id: id })
  return doc && { id: doc._id, name: doc.name, kind: doc.kind, encounters: doc.encounters }
}

// Replaces the cache: instances that left the current season are removed.
export const saveInstances = async (instances: Instances, list: Instance[]) => {
  const syncedAt = new Date()
  await Promise.all(
    list.map(({ id, ...instance }) => instances.replaceOne({ _id: id }, { ...instance, syncedAt }, { upsert: true })),
  )
  await instances.deleteMany({ _id: { $nin: list.map(({ id }) => id) } })
}

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_AGE_MS = 7 * DAY_MS

const isFresh = async (instances: Instances) => {
  const newest = await instances.findOne({}, { sort: { syncedAt: -1 }, projection: { syncedAt: 1 } })
  return Boolean(newest && Date.now() - newest.syncedAt.getTime() < MAX_AGE_MS)
}

type SyncDeps = { instances: Instances; fetchInstances: () => Promise<Instance[]>; log: FastifyBaseLogger }

// Syncs on start when the cache is over a week old, then checks once a day.
export const startGameDataSync = ({ instances, fetchInstances, log }: SyncDeps) => {
  const syncIfStale = async () => {
    try {
      if (await isFresh(instances)) return
      const list = await fetchInstances()
      await saveInstances(instances, list)
      log.info({ instances: list.length }, 'game data synced')
    } catch (error) {
      log.error(error, 'game data sync failed')
    }
  }
  void syncIfStale()
  setInterval(syncIfStale, DAY_MS).unref()
}
