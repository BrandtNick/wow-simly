import type { Collection } from 'mongodb'
import type { ItemLevels, Settings } from 'shared'

const ID = 'droptimizer'

type SettingsDoc = { _id: typeof ID; itemLevels: ItemLevels; updatedAt: Date }
export type SettingsCollection = Collection<SettingsDoc>

// A starting point only: these change every season, so the Settings page
// asks the guild to check them before the first Droptimizer run.
export const defaultItemLevels: ItemLevels = {
  lfr: 285,
  normal: 298,
  heroic: 311,
  mythic: 324,
  mythicPlus: 305,
  vault: 311,
}

export const getSettings = async (settings: SettingsCollection): Promise<Settings> => {
  const doc = await settings.findOne({ _id: ID })
  return { itemLevels: doc?.itemLevels ?? defaultItemLevels, saved: Boolean(doc) }
}

export const saveItemLevels = (settings: SettingsCollection, itemLevels: ItemLevels) =>
  settings.updateOne({ _id: ID }, { $set: { itemLevels, updatedAt: new Date() } }, { upsert: true })
