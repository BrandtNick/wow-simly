import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import type { Blizzard } from '../blizzard/client.ts'
import { errorHandler } from './errors.ts'
import { mediaRoutes } from './media.ts'

const build = async (blizzard: Blizzard | null) => {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  await app.register(mediaRoutes({ blizzard }))
  return app
}

const url = '/api/character-media?region=eu&realm=Argent%20Dawn&name=Zirr'

describe('character media', () => {
  it('returns the render and asks Blizzard once per character', async () => {
    const paths: string[] = []
    const blizzard: Blizzard = {
      get: async (path, schema, options) => {
        paths.push(`${options?.namespace}-${options?.region} ${path}`)
        return schema.parse({ assets: [{ key: 'avatar', value: 'a.jpg' }, { key: 'main-raw', value: 'main.png' }] })
      },
    }
    const app = await build(blizzard)
    expect((await app.inject(url)).json()).toEqual({ render: 'main.png' })
    await app.inject(url)
    expect(paths).toEqual(['profile-eu /profile/wow/character/argent-dawn/zirr/character-media'])
  })

  it('has no render for a missing character or without Blizzard keys', async () => {
    const missing: Blizzard = { get: async () => Promise.reject(Object.assign(new Error('gone'), { status: 404 })) }
    expect((await (await build(missing)).inject(url)).json()).toEqual({ render: null })
    expect((await (await build(null)).inject(url)).json()).toEqual({ render: null })
  })

  it('rejects names that are not character names', async () => {
    const app = await build(null)
    expect((await app.inject('/api/character-media?region=eu&realm=x&name=../x')).statusCode).toBe(400)
  })
})
