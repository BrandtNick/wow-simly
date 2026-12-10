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

export const saveInstance = (instances: Instances, { id, ...instance }: Instance) =>
  instances.replaceOne({ _id: id }, { ...instance, syncedAt: new Date() }, { upsert: true })
