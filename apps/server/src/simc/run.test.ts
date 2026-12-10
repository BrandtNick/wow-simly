import { describe, expect, it } from 'vitest'
import { findSimcError } from './run.ts'

describe('findSimcError', () => {
  it('keeps the last error lines', () => {
    const output = 'SimulationCraft 1210-01\nError: Unable to find item 1\nError: Bad talents\n'
    expect(findSimcError(output)).toBe('Error: Unable to find item 1\nError: Bad talents')
  })

  it('returns null without errors', () => {
    expect(findSimcError('Generating reports...\n')).toBeNull()
  })
})
