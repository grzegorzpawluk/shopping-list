import type { Category, Item } from '../data/types'

export type ItemSortMode = 'category' | 'name' | 'createdAt'

export function sortItems(
  items: readonly Item[],
  categories: readonly Category[],
  mode: ItemSortMode,
): Item[] {
  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  )

  return [...items].sort((first, second) => {
    if (mode === 'name') {
      if (first.checked !== second.checked) {
        return first.checked ? 1 : -1
      }
      const nameDifference = first.name.localeCompare(second.name, 'pl', {
        sensitivity: 'base',
      })
      if (nameDifference !== 0) {
        return nameDifference
      }
      return first.id.localeCompare(second.id)
    }

    if (mode === 'createdAt') {
      if (first.checked !== second.checked) {
        return first.checked ? 1 : -1
      }
      const createdAtDifference = second.createdAt - first.createdAt
      if (createdAtDifference !== 0) {
        return createdAtDifference
      }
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

    return 0
  })
}
