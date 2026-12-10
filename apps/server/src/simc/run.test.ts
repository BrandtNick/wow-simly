import { describe, expect, it } from 'vitest'
import { findSimcError } from './run.ts'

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
