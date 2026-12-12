import type { Region } from 'shared'
import { z } from 'zod'

// Blizzard Game Data API with the client credentials flow: no player login,
// so the OAuth client's redirect URL is never used.
const TOKEN_URL = 'https://oauth.battle.net/token'
// Renew a little before Blizzard expires the token (it lasts 24 h).
const RENEW_EARLY_MS = 60_000
// Blizzard allows 100 requests a second; over that it answers 429.
const MAX_RETRIES = 5
const RETRY_AFTER_MS = 1000

type Options = {
  clientId: string
  clientSecret: string
  region: Region
  fetch?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

const Token = z.object({ access_token: z.string(), expires_in: z.number() })

// static: game data such as raids and items. profile: characters, per region.
export type GetOptions = { namespace?: 'static' | 'profile'; region?: Region }

export type Blizzard = {
  // path like "/data/wow/journal-instance/1302"
  get: <T>(path: string, schema: z.ZodType<T>, options?: GetOptions) => Promise<T>
}

// A failed request keeps its HTTP status, so a caller can treat 404 as "not found".
export const isNotFound = (error: unknown) => (error as { status?: number })?.status === 404

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export const createBlizzard = ({
  clientId,
  clientSecret,
  region,
  fetch = globalThis.fetch,
  now = Date.now,
  sleep = wait,
}: Options): Blizzard => {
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

  const get = async <T>(path: string, schema: z.ZodType<T>, { namespace = 'static', region: target = region }: GetOptions = {}) => {
    const url = new URL(path, `https://${target}.api.blizzard.com`)
    url.searchParams.set('namespace', `${namespace}-${target}`)
    url.searchParams.set('locale', 'en_US')
    // Over the rate limit, waits as long as Blizzard asks (or longer each time) and tries again.
    const request = async (attempt: number): Promise<T> => {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken()}` } })
      if (response.status === 429 && attempt <= MAX_RETRIES) {
        await sleep(Number(response.headers.get('Retry-After')) * 1000 || RETRY_AFTER_MS * attempt)
        return request(attempt + 1)
      }
      if (!response.ok) throw Object.assign(new Error(`Blizzard API ${path} failed (${response.status})`), { status: response.status })
      return schema.parse(await response.json())
    }
    return request(1)
  }

  return { get }
}
