import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { regions } from 'shared'

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URL: z.string().default('mongodb://localhost:27017/wowsim'),
  SIMC_PATH: z.string().default('simc'),
  SIMC_REF: z.string().default('unknown'), // SimC commit the binary was built from
  SIMC_THREADS: z.coerce.number().int().positive().default(availableParallelism()),
  SIMC_TIMEOUT_SEC: z.coerce.number().int().positive().default(900),
  REPORTS_DIR: z.string().default('data/reports'),
  // Built with the SimC binary (Dockerfile); without it Top Gear has no gem or enchant options.
  CATALOG_PATH: z.string().default('data/catalog.json'),
  RESULTS_TTL_DAYS: z.coerce.number().int().positive().default(30),
  // Optional: if set, the web app asks for it once (see access.ts).
  ACCESS_TOKEN: z.string().min(12, 'ACCESS_TOKEN must be at least 12 characters').optional(),
  // Optional: Droptimizer needs them (develop.battle.net, client credentials).
  BLIZZARD_CLIENT_ID: z.string().min(1).optional(),
  BLIZZARD_CLIENT_SECRET: z.string().min(1).optional(),
  BLIZZARD_REGION: z.enum(regions).default('us'),
  CLIENT_DIST: z.string().default(fileURLToPath(new URL('../../client/dist', import.meta.url))),
})

export type Config = Readonly<z.infer<typeof schema>>

export const parseConfig = (env: NodeJS.ProcessEnv): Config => {
  const result = schema.safeParse(env)
  if (!result.success) throw new Error(`Invalid config:\n${z.prettifyError(result.error)}`)
  return Object.freeze(result.data)
}
