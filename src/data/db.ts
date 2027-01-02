import Dexie, { type Table } from 'dexie'
import { NEW_DEFAULT_CATEGORY_NAME, seedDefaultCategories } from './seed'
import type {
  Category,
  Item,
  PendingItemOperation,
  SharedHouseholdSnapshot,
  SharedSnapshotCategory,
  SharedSnapshotItem,
} from './types'

export const DATABASE_NAME = 'shopping-list'

export class ShoppingListDatabase extends Dexie {
  items!: Table<Item, string>
  categories!: Table<Category, string>
  pendingItemOperations!: Table<PendingItemOperation, string>
  sharedHouseholdSnapshots!: Table<SharedHouseholdSnapshot, string>
  sharedSnapshotItems!: Table<SharedSnapshotItem, [string, string]>
  sharedSnapshotCategories!: Table<SharedSnapshotCategory, [string, string]>

  constructor(name = DATABASE_NAME) {
    super(name)

    this.version(1).stores({
      items:
        'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
      categories: 'id, name, order, updatedAt, deletedAt',
    })
    this.on('populate', () => seedDefaultCategories(this))

    this.version(2)
      .stores({
        items:
          'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
        categories: 'id, name, order, updatedAt, deletedAt',
      })
      .upgrade(async (transaction) => {
        const categoriesTable = transaction.table<Category, string>(
          'categories',
        )
        const categories = await categoriesTable.toArray()
        if (
          categories.some(
            (category) =>
              category.name === NEW_DEFAULT_CATEGORY_NAME &&
              category.deletedAt === null,
          )
        ) {
          return
        }

        const order =
          categories.reduce(
            (maxOrder, category) => Math.max(maxOrder, category.order),
            -1,
          ) + 1
        await categoriesTable.add({
          id: crypto.randomUUID(),
          name: NEW_DEFAULT_CATEGORY_NAME,
          order,
          updatedAt: Date.now(),
          deletedAt: null,
        })
      })

    this.version(3)
      .stores({
        items:
          'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
        categories: 'id, name, order, updatedAt, deletedAt',
      })
      .upgrade(async (transaction) => {
        const itemsTable = transaction.table<Item, string>('items')
        await itemsTable.toCollection().modify((item) => {
          if (typeof item.revision !== 'number') {
            item.revision = 0
          }
        })
      })

    this.version(4).stores({
      items:
        'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
      categories: 'id, name, order, updatedAt, deletedAt',
      pendingItemOperations:
        '&operationId, [accountId+householdId+status], itemId, status, sequence, createdAt',
    })

    this.version(5).stores({
      items:
        'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
      categories: 'id, name, order, updatedAt, deletedAt',
      pendingItemOperations:
        '&operationId, [accountId+householdId+status], itemId, status, sequence, createdAt',
      sharedHouseholdSnapshots:
        '&scope, accountId, householdId, lastConfirmedAt, stale',
      sharedSnapshotItems: '[scope+id], scope, id',
      sharedSnapshotCategories: '[scope+id], scope, id',
    })
  }
}

export const database = new ShoppingListDatabase()
