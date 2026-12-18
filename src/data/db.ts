import Dexie, { type Table } from 'dexie'
import { seedDefaultCategories } from './seed'
import type { Category, Item } from './types'

export const DATABASE_NAME = 'shopping-list'

export class ShoppingListDatabase extends Dexie {
  items!: Table<Item, string>
  categories!: Table<Category, string>

  constructor(name = DATABASE_NAME) {
    super(name)

    this.version(1).stores({
      items:
        'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
      categories: 'id, name, order, updatedAt, deletedAt',
    })
    this.on('populate', () => seedDefaultCategories(this))
  }
}

export const database = new ShoppingListDatabase()
