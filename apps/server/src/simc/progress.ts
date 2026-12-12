export type Progress = { progress: number; stage: string }

// e.g. "Generating Baseline: 1/1 [==>.................] 65/500 266.125"
// or "Generating Profileset: c12 6/11 [==>...] 65/500 266.125"
const progressPattern = /([A-Za-z][A-Za-z ]*?): (?:[\w-]+ )?(\d+)\/(\d+) \[[=>.]*\] (\d+)\/(\d+)/

// e.g. "Profilesets (16*1): 36/81 [========>...] avg=108ms". The total grows
// while simc queues work, so callers pass the real profileset count.
const profilesetPattern = /Profilesets \([^)]*\): (\d+)\/\d+ \[/

// One line of simc output as progress, or null when it is not a progress line.
const lineProgress = (line: string, profilesets: number): Progress | null => {
  const sets = profilesets > 0 && line.match(profilesetPattern)
  if (sets) {
    const done = Math.min(Number(sets[1]), profilesets)
    return { progress: Math.floor((done / profilesets) * 100), stage: `Profilesets ${done}/${profilesets}` }
  }
  const match = line.match(progressPattern)
  if (!match) return null
  const [, stage, step, steps, done, total] = match
  const stageShare = Math.min(Number(done) / Number(total), 1)
  return {
    progress: Math.floor(((Number(step) - 1 + stageShare) / Number(steps)) * 100),
    stage: `${stage} ${step}/${steps}`,
  }
}

// The newest progress line in a chunk of output.
export const parseProgress = (output: string, profilesets = 0): Progress | null =>
  output
    .split(/[\r\n]+/)
    .map((line) => lineProgress(line, profilesets))
    .findLast((progress) => progress !== null) ?? null
