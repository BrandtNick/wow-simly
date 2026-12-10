import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { ImportBody, type ImportResult } from 'shared'
import { parseAddonString } from '../simc/addon.ts'
import { armoryArgs, armoryError, importedText, isRealmSlug, realmSlug } from '../simc/armory.ts'
import { runSimc } from '../simc/run.ts'
import { apiError } from './errors.ts'

type Deps = { simcPath: string; apiKey: string | null }

// An import takes 1-2 s, so it runs in the request instead of the job queue.
const IMPORT_TIMEOUT_MS = 60_000

export const armoryRoutes = ({ simcPath, apiKey }: Deps) => async (app: FastifyInstance) => {
  app.post('/api/import', async (request, reply) => {
    if (!apiKey) {
      return reply.code(503).send(apiError('NO_API_KEY', 'Armory import needs Blizzard API keys on the server'))
    }
    const body = ImportBody.parse(request.body)
    if (!isRealmSlug(realmSlug(body.realm))) return reply.code(400).send(apiError('INVALID_INPUT', 'Realm name is not valid'))

    const dir = await mkdtemp(join(tmpdir(), 'import-'))
    try {
      const outcome = await runSimc({
        simcPath,
        cwd: dir,
        args: armoryArgs(body, apiKey),
        timeoutMs: IMPORT_TIMEOUT_MS,
        onOutput: () => {},
      })
      if (!outcome.ok) {
        const message = armoryError(outcome.error, apiKey)
        return reply.code(message.startsWith('Character not found') ? 404 : 502).send(apiError('IMPORT_FAILED', message))
      }
      const parsed = parseAddonString(await readFile(join(dir, 'profile.simc'), 'utf8'))
      if (!parsed.ok) return reply.code(502).send(apiError('IMPORT_FAILED', parsed.error))
      return { text: importedText(parsed.character, body) } satisfies ImportResult
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
}
