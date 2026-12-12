import type { Job } from 'shared'
import { readStored, writeStored } from './storage.ts'

// Each character's best DPS per fight setup, kept in this browser.
type Best = { dps: number; jobId: string; previous?: number }

const STORAGE_KEY = 'sim.bests'

const readBests = () =>
  readStored(STORAGE_KEY, (stored) => (stored && typeof stored === 'object' ? (stored as Record<string, Best>) : {}))

// Sims are only comparable with the same character, spec and fight. Advanced input can change anything.
const setupKey = (job: Job) =>
  job.type === 'advanced'
    ? null
    : [job.character.name, job.character.fields.server, job.character.spec, job.options.fightStyle, job.options.targets, job.options.maxTime].join('|')

// The previous best this sim beat, if it set a new best; undefined otherwise.
// Asking again for the same sim gives the same answer.
export const beatenBest = (job: Job, dps: number) => {
  const key = setupKey(job)
  if (!key) return undefined
  const bests = readBests()
  const stored = bests[key]
  if (stored?.jobId === job.id) return stored.previous
  if (stored && dps <= stored.dps) return undefined
  bests[key] = { dps, jobId: job.id, previous: stored?.dps }
  writeStored(STORAGE_KEY, bests)
  return stored?.dps
}
