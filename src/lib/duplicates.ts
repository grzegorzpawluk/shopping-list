import type { Item, Unit } from '../data/types'
import { normalizeName } from './normalize'
import { convertUnit } from './units'

export type MergeQtyResult =
  { kind: 'merged'; qty: number; unit: Unit } | { kind: 'incompatible' }

type Quantity = Pick<Item, 'qty' | 'unit'>

export function findDuplicate(
  items: readonly Item[],
  name: string,
  excludeId?: string,
): Item | undefined {
  const normalizedName = normalizeName(name)
  if (!normalizedName) {
    return undefined
  }

  return items.find(
    (item) =>
      item.id !== excludeId &&
      item.deletedAt === null &&
      normalizeName(item.name) === normalizedName,
  )
}

export function mergeQty(
  existing: Quantity,
  incoming: Quantity,
): MergeQtyResult {
  const convertedQuantity = convertUnit(
    incoming.qty,
    incoming.unit,
    existing.unit,
  )
  if (convertedQuantity === null) {
    return { kind: 'incompatible' }
  }

  return {
    kind: 'merged',
    qty: existing.qty + convertedQuantity,
    unit: existing.unit,
  }
}
