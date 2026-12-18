import type { Unit } from '../data/types'

export function convertUnit(
  quantity: number,
  from: Unit,
  to: Unit,
): number | null {
  if (from === to) {
    return quantity
  }

  if ((from === 'g' && to === 'kg') || (from === 'ml' && to === 'l')) {
    return quantity / 1000
  }

  if ((from === 'kg' && to === 'g') || (from === 'l' && to === 'ml')) {
    return quantity * 1000
  }

  return null
}
