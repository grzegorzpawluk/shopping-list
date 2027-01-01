import type { Item, Unit } from '../data/types'
import { normalizeName } from './normalize'
import { convertUnit } from './units'

export type MergeQtyResult =
  { kind: 'merged'; qty: number; unit: Unit } | { kind: 'incompatible' }

type Quantity = Pick<Item, 'qty' | 'unit'>

export function findDuplicateGroups(
  items: readonly Item[],
): Item[][] {
  const groups = new Map<string, Item[]>()

  for (const item of items) {
    if (item.deletedAt !== null) {
      continue
    }

    const normalizedName = normalizeName(item.name)
    if (!normalizedName) {
      continue
    }

    const group = groups.get(normalizedName)
    if (group) {
      group.push(item)
    } else {
      groups.set(normalizedName, [item])
    }
  }

  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) =>
      group.sort(
        (first, second) => {
          const createdAtOrder = first.createdAt - second.createdAt
          if (createdAtOrder !== 0) {
            return createdAtOrder
          }
          return first.id < second.id ? -1 : first.id > second.id ? 1 : 0
        },
      ),
    )
    .sort((first, second) =>
      normalizeName(first[0].name).localeCompare(normalizeName(second[0].name)),
    )
}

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
