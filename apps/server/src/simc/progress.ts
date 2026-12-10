export type Progress = { progress: number; stage: string }

// e.g. "Generating Baseline: 1/1 [==>.................] 65/500 266.125"
const progressPattern = /([A-Za-z][A-Za-z ]*?): (\d+)\/(\d+) \[[=>.]*\] (\d+)\/(\d+)/

export const parseProgress = (output: string): Progress | null => {
  const lines = output.split(/[\r\n]+/)
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = lines[i]!.match(progressPattern)
    if (!match) continue
    const [, stage, step, steps, done, total] = match
    const stageShare = Math.min(Number(done) / Number(total), 1)
    return {
      progress: Math.floor(((Number(step) - 1 + stageShare) / Number(steps)) * 100),
      stage: `${stage} ${step}/${steps}`,
    }
  }
  return null
}
