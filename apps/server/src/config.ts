import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URL: z.string().default('mongodb://localhost:27017/wowsim'),
  SIMC_PATH: z.string().default('simc'),
  SIMC_TAG: z.string().default('unknown'),
  SIMC_THREADS: z.coerce.number().int().positive().default(availableParallelism()),
  SIMC_TIMEOUT_SEC: z.coerce.number().int().positive().default(900),
  REPORTS_DIR: z.string().default('data/reports'),
  WEB_DIST: z.string().default(fileURLToPath(new URL('../../web/dist', import.meta.url))),
})

export type Config = Readonly<z.infer<typeof schema>>

export const parseConfig = (env: NodeJS.ProcessEnv): Config => {
  const result = schema.safeParse(env)
  if (!result.success) throw new Error(`Invalid config:\n${z.prettifyError(result.error)}`)
  return Object.freeze(result.data)
}
