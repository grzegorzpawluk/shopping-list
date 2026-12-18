import type { Item } from '../data/types'

export interface ItemGroup {
  categoryId: string
  items: Item[]
}

export function groupItemsByCategory(items: readonly Item[]): ItemGroup[] {
  const groupedItems = new Map<string, Item[]>()

  for (const item of items) {
    const categoryItems = groupedItems.get(item.categoryId)
    if (categoryItems) {
      categoryItems.push(item)
    } else {
      groupedItems.set(item.categoryId, [item])
    }
  }

  return Array.from(groupedItems, ([categoryId, categoryItems]) => ({
    categoryId,
    items: categoryItems,
  }))
}
