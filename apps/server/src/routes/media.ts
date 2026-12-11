import type { FastifyInstance } from 'fastify'
import { regions, type CharacterMedia } from 'shared'
import { z } from 'zod'
import { isNotFound, type Blizzard } from '../blizzard/client.ts'
import { realmSlug } from '../simc/armory.ts'

// A character's render from the Blizzard profile API, for the results banner.

const Query = z.object({
  region: z.enum(regions),
  realm: z.string().trim().min(1).max(64),
  name: z.string().trim().regex(/^\p{L}{2,12}$/u),
})

const Media = z.object({ assets: z.array(z.object({ key: z.string(), value: z.string() })).default([]) })

// Characters change gear rarely; a missing one may be created later.
const CACHE_MS = 6 * 60 * 60 * 1000

type Deps = { blizzard: Blizzard | null; now?: () => number }

export const mediaRoutes = ({ blizzard, now = Date.now }: Deps) => async (app: FastifyInstance) => {
  const cache = new Map<string, { media: CharacterMedia; at: number }>()

  app.get('/api/character-media', async (request): Promise<CharacterMedia> => {
    const { region, realm, name } = Query.parse(request.query)
    if (!blizzard) return { render: null }
    const path = `/profile/wow/character/${realmSlug(realm)}/${encodeURIComponent(name.toLowerCase())}/character-media`
    const key = `${region}${path}`
    const cached = cache.get(key)
    if (cached && now() - cached.at < CACHE_MS) return cached.media

    const media = await blizzard.get(path, Media, { namespace: 'profile', region }).then(
      ({ assets }) => ({ render: assets.find((asset) => asset.key === 'main-raw')?.value ?? null }),
      (error: unknown) => {
        if (isNotFound(error)) return { render: null }
        throw error
      },
    )
    cache.set(key, { media, at: now() })
    return media
  })
}
