import { describe, expect, it } from 'vitest'
import { findSimcError, runSimc } from './run.ts'

describe('findSimcError', () => {
  it('keeps the last error lines', () => {
    const output = 'SimulationCraft 1210-01\nError: Unable to find item 1\nError: Bad talents\n'
    expect(findSimcError(output)).toBe('Error: Unable to find item 1\nError: Bad talents')
  })

  it('ignores the precision shown in progress lines', () => {
    expect(findSimcError('Generating Baseline: 1/20 [====>] 1132/1132 29.080 Mean=154513 Error=0.191% 2.432')).toBeNull()
  })

  it('returns null without errors', () => {
    expect(findSimcError('Generating reports...\n')).toBeNull()
  })
})

describe('runSimc', () => {
  // sleep stands in for a long sim.
  const run = (signal: AbortSignal) =>
    runSimc({ simcPath: 'sleep', cwd: '.', args: ['10'], timeoutMs: 20_000, onOutput: () => {}, signal })

  it('kills the process when cancelled', async () => {
    const controller = new AbortController()
    const started = Date.now()
    const outcome = run(controller.signal)
    setTimeout(() => controller.abort(), 50)
    expect(await outcome).toEqual({ ok: false, error: 'Cancelled' })
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('does not start when already cancelled', async () => {
    expect(await run(AbortSignal.abort())).toEqual({ ok: false, error: 'Cancelled' })
  })
})
