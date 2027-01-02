import type { ShoppingListDatabase } from './db'
import type {
  Category,
  Item,
  SharedHouseholdSnapshot,
} from './types'

export function sharedSnapshotScope(
  accountId: string,
  householdId: string,
): string {
  return `${accountId}:${householdId}`
}

export class SharedSnapshotStore {
  private readonly database: ShoppingListDatabase

  constructor(database: ShoppingListDatabase) {
    this.database = database
  }

  async get(
    accountId: string,
    householdId: string,
  ): Promise<SharedHouseholdSnapshot | undefined> {
    return this.database.sharedHouseholdSnapshots.get(
      sharedSnapshotScope(accountId, householdId),
    )
  }

  async getItems(
    accountId: string,
    householdId: string,
  ): Promise<Item[]> {
    const snapshot = await this.get(accountId, householdId)
    if (!snapshot || snapshot.blocked === true) {
      return []
    }
    const scope = sharedSnapshotScope(accountId, householdId)
    const records = await this.database.sharedSnapshotItems
      .where('scope')
      .equals(scope)
      .toArray()
    return records.map((record) => ({
      id: record.id,
      name: record.name,
      qty: record.qty,
      unit: record.unit,
      categoryId: record.categoryId,
      checked: record.checked,
      recurring: record.recurring,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      deletedAt: record.deletedAt,
      revision: record.revision,
    }))
  }

  async getCategories(
    accountId: string,
    householdId: string,
  ): Promise<Category[]> {
    const snapshot = await this.get(accountId, householdId)
    if (!snapshot || snapshot.blocked === true) {
      return []
    }
    const scope = sharedSnapshotScope(accountId, householdId)
    const records = await this.database.sharedSnapshotCategories
      .where('scope')
      .equals(scope)
      .toArray()
    return records.map((record) => ({
      id: record.id,
      name: record.name,
      order: record.order,
      updatedAt: record.updatedAt,
      deletedAt: record.deletedAt,
    }))
  }

  async replaceConfirmed(
    accountId: string,
    householdId: string,
    items: Item[],
    categories: Category[],
  ): Promise<SharedHouseholdSnapshot> {
    const scope = sharedSnapshotScope(accountId, householdId)
    const existing = await this.database.sharedHouseholdSnapshots.get(scope)
    if (existing?.blocked === true) {
      return existing
    }
    const snapshot: SharedHouseholdSnapshot = {
      scope,
      accountId,
      householdId,
      lastConfirmedAt: Date.now(),
      stale: false,
      blocked: false,
    }

    await this.database.transaction(
      'rw',
      this.database.sharedHouseholdSnapshots,
      this.database.sharedSnapshotItems,
      this.database.sharedSnapshotCategories,
      async () => {
        await this.database.sharedSnapshotItems
          .where('scope')
          .equals(scope)
          .delete()
        await this.database.sharedSnapshotCategories
          .where('scope')
          .equals(scope)
          .delete()
        await this.database.sharedSnapshotItems.bulkPut(
          items.map((item) => ({ ...item, scope })),
        )
        await this.database.sharedSnapshotCategories.bulkPut(
          categories.map((category) => ({ ...category, scope })),
        )
        await this.database.sharedHouseholdSnapshots.put(snapshot)
      },
    )
    return snapshot
  }

  async markStale(
    accountId: string,
    householdId: string,
  ): Promise<void> {
    const scope = sharedSnapshotScope(accountId, householdId)
    await this.database.sharedHouseholdSnapshots.update(scope, {
      stale: true,
    })
  }

  async block(
    accountId: string,
    householdId: string,
  ): Promise<void> {
    const scope = sharedSnapshotScope(accountId, householdId)
    const snapshot = await this.database.sharedHouseholdSnapshots.get(scope)
    await this.database.transaction(
      'rw',
      this.database.sharedHouseholdSnapshots,
      this.database.sharedSnapshotItems,
      this.database.sharedSnapshotCategories,
      async () => {
        await this.database.sharedSnapshotItems
          .where('scope')
          .equals(scope)
          .delete()
        await this.database.sharedSnapshotCategories
          .where('scope')
          .equals(scope)
          .delete()
        if (snapshot) {
          await this.database.sharedHouseholdSnapshots.put({
            ...snapshot,
            stale: true,
            blocked: true,
          })
        }
      },
    )
  }
}
