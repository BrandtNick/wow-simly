import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createBlizzard, isNotFound } from './client.ts'

type Call = { url: string; init?: RequestInit }

const fakeFetch = (responses: Record<string, () => Response>) => {
  const calls: Call[] = []
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, init })
    const key = Object.keys(responses).find((prefix) => url.startsWith(prefix))
    return key ? responses[key]!() : new Response('not found', { status: 404 })
  }
  return { calls, fetch: fetch as typeof globalThis.fetch }
}

const token = () => Response.json({ access_token: 'abc', expires_in: 86399 })
const instance = () => Response.json({ id: 1302, name: 'Some Raid' })
const Instance = z.object({ id: z.number(), name: z.string() })

describe('createBlizzard', () => {
  it('logs in with client credentials and sends the token as a header', async () => {
    const { calls, fetch } = fakeFetch({ 'https://oauth.battle.net/token': token, 'https://eu.api.blizzard.com': instance })
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 'secret', region: 'eu', fetch })

    expect(await blizzard.get('/data/wow/journal-instance/1302', Instance)).toEqual({ id: 1302, name: 'Some Raid' })
    expect(calls[0]!.init?.headers).toMatchObject({ Authorization: `Basic ${btoa('id:secret')}` })
    expect(calls[0]!.init?.body).toBe('grant_type=client_credentials')
    expect(calls[1]!.url).toBe(
      'https://eu.api.blizzard.com/data/wow/journal-instance/1302?namespace=static-eu&locale=en_US',
    )
    expect(calls[1]!.init?.headers).toEqual({ Authorization: 'Bearer abc' })
  })

  it('reuses the token until it is about to expire', async () => {
    let time = 0
    const { calls, fetch } = fakeFetch({ 'https://oauth.battle.net/token': token, 'https://us.api.blizzard.com': instance })
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 's', region: 'us', fetch, now: () => time })

    await Promise.all([blizzard.get('/a', Instance), blizzard.get('/b', Instance)])
    time = 86_000_000
    await blizzard.get('/c', Instance)
    expect(calls.filter((call) => call.url.includes('oauth'))).toHaveLength(1)
    time = 86_400_000
    await blizzard.get('/d', Instance)
    expect(calls.filter((call) => call.url.includes('oauth'))).toHaveLength(2)
  })

  it('reports a failed login and tries again next time', async () => {
    let status = 401
    const { fetch } = fakeFetch({
      'https://oauth.battle.net/token': () => (status === 200 ? token() : new Response('', { status })),
      'https://us.api.blizzard.com': instance,
    })
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 'bad', region: 'us', fetch })

    await expect(blizzard.get('/a', Instance)).rejects.toThrow('Blizzard login failed (401)')
    status = 200
    await expect(blizzard.get('/a', Instance)).resolves.toMatchObject({ id: 1302 })
  })

  it('waits and retries when rate limited', async () => {
    let limited = 2
    const waits: number[] = []
    const { fetch } = fakeFetch({
      'https://oauth.battle.net/token': token,
      'https://us.api.blizzard.com': () => (limited-- > 0 ? new Response('', { status: 429 }) : instance()),
    })
    const sleep = async (ms: number) => void waits.push(ms)
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 's', region: 'us', fetch, sleep })
    await expect(blizzard.get('/a', Instance)).resolves.toMatchObject({ id: 1302 })
    expect(waits).toEqual([1000, 2000])
  })

  it('reports a failed request with its path', async () => {
    const { fetch } = fakeFetch({ 'https://oauth.battle.net/token': token })
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 's', region: 'us', fetch })
    await expect(blizzard.get('/data/wow/item/1', Instance)).rejects.toThrow('Blizzard API /data/wow/item/1 failed (404)')
  })

  it('reads character profiles in their own region', async () => {
    const { calls, fetch } = fakeFetch({ 'https://oauth.battle.net/token': token, 'https://us.api.blizzard.com': instance })
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 's', region: 'eu', fetch })
    await blizzard.get('/profile/wow/character/stormrage/someone', Instance, { namespace: 'profile', region: 'us' })
    expect(calls[1]!.url).toBe('https://us.api.blizzard.com/profile/wow/character/stormrage/someone?namespace=profile-us&locale=en_US')
  })

  it('marks a missing resource as not found', async () => {
    const { fetch } = fakeFetch({ 'https://oauth.battle.net/token': token })
    const blizzard = createBlizzard({ clientId: 'id', clientSecret: 's', region: 'eu', fetch })
    const error = await blizzard.get('/profile/wow/character/x/y', Instance).catch((caught: unknown) => caught)
    expect(isNotFound(error)).toBe(true)
    expect(isNotFound(new Error('other'))).toBe(false)
  })
})
