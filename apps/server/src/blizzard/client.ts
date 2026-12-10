import { z } from 'zod'

// Blizzard Game Data API with the client credentials flow: no player login,
// so the OAuth client's redirect URL is never used.
const TOKEN_URL = 'https://oauth.battle.net/token'
// Renew a little before Blizzard expires the token (it lasts 24 h).
const RENEW_EARLY_MS = 60_000

export const regions = ['us', 'eu', 'kr', 'tw'] as const
export type Region = (typeof regions)[number]

type Options = {
  clientId: string
  clientSecret: string
  region: Region
  fetch?: typeof fetch
  now?: () => number
}

const Token = z.object({ access_token: z.string(), expires_in: z.number() })

export type Blizzard = {
  // path like "/data/wow/journal-instance/1302"; static game data namespace.
  get: <T>(path: string, schema: z.ZodType<T>) => Promise<T>
}

export const createBlizzard = ({ clientId, clientSecret, region, fetch = globalThis.fetch, now = Date.now }: Options): Blizzard => {
  let token: Promise<{ value: string; expiresAt: number }> | null = null

  const requestToken = async () => {
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    })
    if (!response.ok) throw new Error(`Blizzard login failed (${response.status}). Check the client ID and secret.`)
    const { access_token, expires_in } = Token.parse(await response.json())
    return { value: access_token, expiresAt: now() + expires_in * 1000 - RENEW_EARLY_MS }
  }

  // Shares one request between parallel callers; a failed request is not cached.
  const accessToken = async () => {
    const current = token && (await token.catch(() => null))
    if (current && current.expiresAt > now()) return current.value
    token = requestToken()
    return (await token).value
  }

  const get = async <T>(path: string, schema: z.ZodType<T>) => {
    const url = new URL(path, `https://${region}.api.blizzard.com`)
    url.searchParams.set('namespace', `static-${region}`)
    url.searchParams.set('locale', 'en_US')
    const response = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken()}` } })
    if (!response.ok) throw new Error(`Blizzard API ${path} failed (${response.status})`)
    return schema.parse(await response.json())
  }

  return { get }
}
