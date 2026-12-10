import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { setupAccess } from './access.ts'
import { errorHandler } from './routes/errors.ts'

const build = async (token: string | null) => {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  await setupAccess(app, token)
  app.get('/api/jobs', async () => ({ ok: true }))
  app.get('/api/health', async () => ({ ok: true }))
  return app
}

describe('access token', () => {
  it('lets everything through without a token', async () => {
    const app = await build(null)
    expect((await app.inject('/api/jobs')).statusCode).toBe(200)
    expect((await app.inject('/api/session')).json()).toEqual({ required: false, authorized: true })
  })

  it('guards the API until the right token is sent', async () => {
    const app = await build('guild-secret')
    expect((await app.inject('/api/jobs')).statusCode).toBe(401)
    expect((await app.inject('/api/health')).statusCode).toBe(200)

    const wrong = await app.inject({ method: 'POST', url: '/api/session', payload: { token: 'nope' } })
    expect(wrong.statusCode).toBe(401)
    expect(wrong.cookies).toEqual([])

    const login = await app.inject({ method: 'POST', url: '/api/session', payload: { token: 'guild-secret' } })
    expect(login.statusCode).toBe(204)
    expect(login.cookies).toMatchObject([{ name: 'access', httpOnly: true, sameSite: 'Strict' }])
    const access = login.cookies[0]?.value ?? ''
    expect(access).not.toContain('guild-secret')

    const cookies = { access }
    expect((await app.inject({ url: '/api/jobs', cookies })).statusCode).toBe(200)
    expect((await app.inject({ url: '/api/session', cookies })).json()).toEqual({ required: true, authorized: true })
    expect((await app.inject({ url: '/api/jobs', cookies: { access: 'forged' } })).statusCode).toBe(401)
  })
})
