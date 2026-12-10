import { describe, expect, it } from 'vitest'
import { parseProgress } from './progress.ts'

describe('parseProgress', () => {
  it('reads the last progress line in a chunk', () => {
    const chunk =
      'Generating Baseline: 1/1 [>...................] 17/500 180.132\r' +
      'Generating Baseline: 1/1 [=====>..............] 125/500 306.378\r'
    expect(parseProgress(chunk)).toEqual({ progress: 25, stage: 'Generating Baseline 1/1' })
  })

  it('spreads progress across stages', () => {
    expect(parseProgress('Generating Haste: 3/4 [==========>.........] 50/100 1.0')).toEqual({
      progress: 62,
      stage: 'Generating Haste 3/4',
    })
  })

  it('reads profilesets run one by one', () => {
    expect(parseProgress('Generating Profileset: c12 6/11 [=========>..........] 250/500 1.0')).toEqual({
      progress: 50,
      stage: 'Generating Profileset 6/11',
    })
  })

  it('counts finished profilesets against the real total', () => {
    const line = 'Profilesets (16*1): 36/81 [========>...........] avg=108.446ms done=5s left=5s     '
    expect(parseProgress(line, 200)).toEqual({ progress: 18, stage: 'Profilesets 36/200' })
  })

  it('returns null without a progress line', () => {
    expect(parseProgress('Simulating... ( iterations=500 )\n')).toBeNull()
  })
})
