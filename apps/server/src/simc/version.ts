import { execFile } from 'node:child_process'

export type SimcVersion = { simc: string; game: string }

// Matches e.g. "SimulationCraft 1210-01 for World of Warcraft 12.1.5.70529 Live"
export const parseSimcVersion = (output: string): SimcVersion | null => {
  const match = output.match(/SimulationCraft (\S+) for World of Warcraft (\S+)/)
  return match ? { simc: match[1]!, game: match[2]! } : null
}

// simc with no input prints its version and exits non-zero, so the exit code is ignored.
export const readSimcVersion = (simcPath: string): Promise<SimcVersion | null> =>
  new Promise((resolve) => {
    execFile(simcPath, { timeout: 5000 }, (_error, stdout, stderr) => {
      resolve(parseSimcVersion(`${stdout}${stderr}`))
    })
  })
