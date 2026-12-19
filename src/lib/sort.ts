import type { Category, Item } from '../data/types'

export type ItemSortMode =
  'category' | 'nameAsc' | 'nameDesc' | 'createdAtAsc' | 'createdAtDesc'

function compareNames(first: Item, second: Item): number {
  return first.name.localeCompare(second.name, 'pl', {
    sensitivity: 'base',
  })
}

export function sortItems(
  items: readonly Item[],
  categories: readonly Category[],
  mode: ItemSortMode,
): Item[] {
  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  )

  return [...items].sort((first, second) => {
    if (mode !== 'category') {
      if (first.checked !== second.checked) {
        return first.checked ? 1 : -1
      }

      const direction = mode === 'nameDesc' || mode === 'createdAtDesc' ? -1 : 1
      const comparison =
        mode === 'nameAsc' || mode === 'nameDesc'
          ? compareNames(first, second)
          : first.createdAt - second.createdAt

      if (comparison !== 0) return comparison * direction
      return first.id.localeCompare(second.id)
    }

    const firstCategory = categoriesById.get(first.categoryId)
    const secondCategory = categoriesById.get(second.categoryId)
    const categoryOrderDifference =
      (firstCategory?.order ?? Number.MAX_SAFE_INTEGER) -
      (secondCategory?.order ?? Number.MAX_SAFE_INTEGER)

    if (categoryOrderDifference !== 0) {
      return categoryOrderDifference
    }

    if (first.categoryId !== second.categoryId) {
      const categoryNameDifference = (firstCategory?.name ?? '').localeCompare(
        secondCategory?.name ?? '',
        'pl',
        {
          sensitivity: 'base',
        },
      )
      if (categoryNameDifference !== 0) {
        return categoryNameDifference
      }

      const categoryIdDifference = first.categoryId.localeCompare(
        second.categoryId,
      )
      if (categoryIdDifference !== 0) {
        return categoryIdDifference
      }
    }

    if (first.checked !== second.checked) {
      return first.checked ? 1 : -1
    }

    const nameDifference = compareNames(first, second)
    return nameDifference === 0
      ? first.id.localeCompare(second.id)
      : nameDifference
  })
}
