import { createHash, timingSafeEqual } from 'node:crypto'
import cookie from '@fastify/cookie'
import type { FastifyInstance } from 'fastify'
import { SessionBody, type Session } from 'shared'
import { apiError } from './routes/errors.ts'

// Optional shared token for the guild (ACCESS_TOKEN). A browser that sends the
// right token gets a cookie, which EventSource and report links send too.

const COOKIE = 'access'
const YEAR_SEC = 365 * 24 * 60 * 60
const FAIL_DELAY_MS = 1000 // slows down guessing

const sha256 = (text: string) => createHash('sha256').update(text).digest()
// Hashing both sides gives equal lengths, as timingSafeEqual needs.
const same = (a: string, b: string) => timingSafeEqual(sha256(a), sha256(b))

const isOpen = (url: string) => {
  const [path = ''] = url.split('?')
  return !path.startsWith('/api/') || path === '/api/health' || path === '/api/session'
}

// Called on the root app, not registered as a plugin, so the hook guards every route.
export const setupAccess = async (app: FastifyInstance, token: string | null) => {
  await app.register(cookie)
  // The cookie holds a hash, so the token itself is not stored in the browser.
  const cookieValue = token && sha256(token).toString('hex')
  const authorized = (value?: string) => !cookieValue || (value !== undefined && same(value, cookieValue))

  app.addHook('onRequest', async (request, reply) => {
    if (isOpen(request.url) || authorized(request.cookies[COOKIE])) return
    return reply.code(401).send(apiError('UNAUTHORIZED', 'Enter the access token'))
  })

  app.get('/api/session', async (request): Promise<Session> => ({
    required: token !== null,
    authorized: authorized(request.cookies[COOKIE]),
  }))

  app.post('/api/session', async (request, reply) => {
    const body = SessionBody.parse(request.body)
    if (!token || !cookieValue) return reply.code(204).send()
    if (!same(body.token, token)) {
      await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS))
      return reply.code(401).send(apiError('UNAUTHORIZED', 'Wrong access token'))
    }
    return reply
      .setCookie(COOKIE, cookieValue, {
        path: '/',
        httpOnly: true,
        sameSite: 'strict',
        secure: request.protocol === 'https',
        maxAge: YEAR_SEC,
      })
      .code(204)
      .send()
  })
}
