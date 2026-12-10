import type { FastifyInstance } from 'fastify'
import { SettingsBody } from 'shared'
import { getSettings, saveItemLevels, type SettingsCollection } from '../settings.ts'

export const settingsRoutes = ({ settings }: { settings: SettingsCollection }) => async (app: FastifyInstance) => {
  app.get('/api/settings', () => getSettings(settings))

  app.put('/api/settings', async (request) => {
    await saveItemLevels(settings, SettingsBody.parse(request.body).itemLevels)
    return getSettings(settings)
  })
}
