import { describe, expect, it } from 'vitest'
import { convertUnit } from './units'

describe('convertUnit', () => {
  it.each([
    [500, 'g', 'kg', 0.5],
    [1, 'kg', 'g', 1000],
    [250, 'ml', 'l', 0.25],
    [2, 'l', 'ml', 2000],
    [3, 'szt', 'szt', 3],
  ] as const)('converts %s %s to %s', (quantity, from, to, expected) => {
    expect(convertUnit(quantity, from, to)).toBe(expected)
  })

  it('returns null for units that cannot be converted', () => {
    expect(convertUnit(1, 'szt', 'kg')).toBeNull()
  })
})
