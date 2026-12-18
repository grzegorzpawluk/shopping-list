import type { ShoppingListDatabase } from './db'
import type { Category } from './types'

const defaultCategoryNames = [
  'Warzywa i owoce',
  'Pieczywo',
  'Nabiał',
  'Mięso i ryby',
  'Produkty suche',
  'Napoje',
  'Chemia i higiena',
  'Inne',
] as const

function createCategory(
  name: string,
  order: number,
  updatedAt: number,
): Category {
  return {
    id: crypto.randomUUID(),
    name,
    order,
    updatedAt,
    deletedAt: null,
  }
}

export async function seedDefaultCategories(
  database: ShoppingListDatabase,
): Promise<void> {
  await database.transaction('rw', database.categories, async () => {
    const categories = await database.categories.toArray()
    const existingNames = new Set(categories.map((category) => category.name))
    const nextOrder =
      categories.reduce(
        (maxOrder, category) => Math.max(maxOrder, category.order),
        -1,
      ) + 1
    const updatedAt = Date.now()
    const missingCategories = defaultCategoryNames
      .filter((name) => !existingNames.has(name))
      .map((name, index) => createCategory(name, nextOrder + index, updatedAt))

    if (missingCategories.length > 0) {
      await database.categories.bulkAdd(missingCategories)
    }
  })
}
