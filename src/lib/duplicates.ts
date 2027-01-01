import type { Item, Unit } from '../data/types'
import { normalizeName } from './normalize'
import { convertUnit } from './units'

export type MergeQtyResult =
  { kind: 'merged'; qty: number; unit: Unit } | { kind: 'incompatible' }

type Quantity = Pick<Item, 'qty' | 'unit'>

export type DuplicateMatch =
  | { kind: 'exact'; item: Item }
  | { kind: 'similar'; item: Item }

function editDistance(first: string, second: string): number {
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index)

  for (let firstIndex = 1; firstIndex <= first.length; firstIndex += 1) {
    const current = [firstIndex]
    for (let secondIndex = 1; secondIndex <= second.length; secondIndex += 1) {
      current[secondIndex] =
        first[firstIndex - 1] === second[secondIndex - 1]
          ? previous[secondIndex - 1]
          : 1 +
            Math.min(
              previous[secondIndex],
              current[secondIndex - 1],
              previous[secondIndex - 1],
            )
    }
    previous = current
  }

  return previous[second.length]
}

function similarityScore(first: string, second: string): number {
  const maxLength = Math.max(first.length, second.length)
  if (maxLength === 0) {
    return 1
  }
  return 1 - editDistance(first, second) / maxLength
}

function isSimilarName(first: string, second: string): boolean {
  if (!first || !second) {
    return false
  }

  const shorter = first.length <= second.length ? first : second
  const longer = first.length <= second.length ? second : first
  if (
    shorter.length >= 4 &&
    (longer.startsWith(`${shorter} `) ||
      longer.endsWith(` ${shorter}`) ||
      longer.includes(` ${shorter} `))
  ) {
    return true
  }

  if (Math.min(first.length, second.length) < 5) {
    return false
  }

  return similarityScore(first, second) >= 0.82
}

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
  return findDuplicateMatch(items, name, excludeId)?.item
}

export function findDuplicateMatch(
  items: readonly Item[],
  name: string,
  excludeId?: string,
): DuplicateMatch | undefined {
  const normalizedName = normalizeName(name)
  if (!normalizedName) {
    return undefined
  }

  const activeItems = items.filter(
    (item) => item.id !== excludeId && item.deletedAt === null,
  )
  const exact = activeItems.find(
    (item) => normalizeName(item.name) === normalizedName,
  )
  if (exact) {
    return { kind: 'exact', item: exact }
  }

  const similar = activeItems
    .map((item) => ({
      item,
      score: similarityScore(normalizedName, normalizeName(item.name)),
    }))
    .filter(({ item }) =>
      isSimilarName(normalizedName, normalizeName(item.name)),
    )
    .sort((first, second) => {
      const scoreOrder = second.score - first.score
      if (scoreOrder !== 0) {
        return scoreOrder
      }
      const nameOrder = normalizeName(first.item.name).localeCompare(
        normalizeName(second.item.name),
      )
      if (nameOrder !== 0) {
        return nameOrder
      }
      return first.item.id.localeCompare(second.item.id)
    })[0]

  return similar ? { kind: 'similar', item: similar.item } : undefined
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
