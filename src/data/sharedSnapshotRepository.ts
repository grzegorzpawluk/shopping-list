import Dexie from 'dexie'
import type { ShoppingListDatabase } from './db'
import { SharedSnapshotStore } from './sharedSnapshotStore'
import { PendingItemOutbox } from './pendingItemOutbox'
import type {
  ItemChanges,
  ItemUpdate,
  ListRepository,
  RepositoryErrorHandler,
  RepositorySyncStatus,
} from './repository'
import type { Category, Item } from './types'
import type { PendingItemConflict } from './pendingItemOutbox'

export class SharedSnapshotRepository implements ListRepository {
  private readonly store: SharedSnapshotStore
  private readonly outbox: PendingItemOutbox
  private readonly database: ShoppingListDatabase
  private readonly accountId: string
  private readonly householdId: string

  constructor(
    database: ShoppingListDatabase,
    accountId: string,
    householdId: string,
  ) {
    this.database = database
    this.accountId = accountId
    this.householdId = householdId
    this.store = new SharedSnapshotStore(database)
    this.outbox = new PendingItemOutbox(database)
  }

  async initialize(): Promise<void> {
    await this.store.get(this.accountId, this.householdId)
  }

  subscribeSyncStatus(
    callback: (status: RepositorySyncStatus) => void,
  ): () => void {
    let active = true
    const subscription = Dexie.liveQuery(async () => ({
      snapshot: await this.store.get(this.accountId, this.householdId),
      pending: await this.outbox.getPending(this.accountId, this.householdId),
    })).subscribe(
      (value) => {
        if (active) {
          callback({
            mode: 'shared',
            state: 'synchronizing',
            hasPendingChanges: value.pending.length > 0,
            lastConfirmedAt: value.snapshot?.lastConfirmedAt ?? null,
          })
        }
      },
      () => undefined,
    )
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }

  async getItems(): Promise<Item[]> {
    return this.projectItems()
  }

  async getCategories(): Promise<Category[]> {
    return this.store.getCategories(this.accountId, this.householdId)
  }

  subscribeItems(
    callback: (items: Item[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    const subscription = Dexie.liveQuery(() => this.projectItems()).subscribe(
      (items) => callback(items),
      (error) => onError(error),
    )
    return () => subscription.unsubscribe()
  }

  subscribeCategories(
    callback: (categories: Category[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    const subscription = Dexie.liveQuery(() =>
      this.store.getCategories(this.accountId, this.householdId),
    ).subscribe(
      (categories) => callback(categories),
      (error) => onError(error),
    )
    return () => subscription.unsubscribe()
  }

  async upsertItem(item: Item): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.pendingItemOperations,
      this.database.sharedHouseholdSnapshots,
      async () => {
        await this.outbox.enqueueCreate(
          this.accountId,
          this.householdId,
          item,
        )
        await this.store.markStale(this.accountId, this.householdId)
      },
    )
  }

  async updateItem(
    id: string,
    changes: ItemChanges,
    expectedRevision: number,
    baseItem?: Item,
  ): Promise<void> {
    await this.updateItems([{ id, changes, expectedRevision, baseItem }])
  }

  async updateItems(updates: ItemUpdate[]): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.pendingItemOperations,
      this.database.sharedHouseholdSnapshots,
      async () => {
        for (const update of updates) {
          const snapshotItem =
            update.baseItem ??
            (await this.store
              .getItems(this.accountId, this.householdId)
              .then((items) => items.find((item) => item.id === update.id)))
          await this.outbox.enqueueUpdate(
            this.accountId,
            this.householdId,
            update.id,
            update.changes,
            update.expectedRevision,
            snapshotItem,
          )
        }
        await this.store.markStale(this.accountId, this.householdId)
      },
    )
  }

  async softDeleteItem(
    id: string,
    expectedRevision: number,
    baseItem?: Item,
  ): Promise<void> {
    const snapshotItem =
      baseItem ??
      (await this.store
        .getItems(this.accountId, this.householdId)
        .then((items) => items.find((item) => item.id === id)))
    if (!snapshotItem) {
      throw new Error(`Cannot delete shared snapshot item "${id}".`)
    }
    await this.database.transaction(
      'rw',
      this.database.pendingItemOperations,
      this.database.sharedHouseholdSnapshots,
      async () => {
        await this.outbox.enqueueSoftDelete(
          this.accountId,
          this.householdId,
          { ...snapshotItem, revision: expectedRevision },
        )
        await this.store.markStale(this.accountId, this.householdId)
      },
    )
  }

  async getPendingItemConflicts(): Promise<PendingItemConflict[]> {
    return this.outbox.getConflicts(this.accountId, this.householdId)
  }

  subscribePendingItemConflicts(
    callback: (conflicts: PendingItemConflict[]) => void,
  ): () => void {
    return this.outbox.subscribeConflicts(
      this.accountId,
      this.householdId,
      callback,
    )
  }

  async discardPendingItemConflict(operationId: string): Promise<void> {
    await this.outbox.discardConflict(operationId)
  }

  async mergeItems(keepId: string, removeId: string): Promise<void> {
    void keepId
    void removeId
    throw new Error(
      'Snapshot merge requires authorized server synchronization.',
    )
  }

  async upsertCategory(category: Category): Promise<void> {
    void category
    throw new Error(
      'Snapshot categories cannot be changed before authorization.',
    )
  }

  async softDeleteCategory(categoryId: string): Promise<void> {
    void categoryId
    throw new Error(
      'Snapshot categories cannot be changed before authorization.',
    )
  }

  async bulkApply(changes: {
    items?: Item[]
    categories?: Category[]
  }): Promise<void> {
    void changes
    throw new Error(
      'Snapshot bulk changes require authorized server synchronization.',
    )
  }

  private async projectItems(): Promise<Item[]> {
    const [snapshotItems, operations, conflicts] = await Promise.all([
      this.store.getItems(this.accountId, this.householdId),
      this.database.pendingItemOperations
        .where('[accountId+householdId+status]')
        .equals([this.accountId, this.householdId, 'pending'])
        .sortBy('sequence'),
      this.outbox.getConflicts(this.accountId, this.householdId),
    ])
    const byId = new Map(snapshotItems.map((item) => [item.id, item]))

    for (const operation of [...operations, ...conflicts].sort(
      (first, second) => first.sequence - second.sequence,
    )) {
      if (operation.kind === 'createItem') {
        byId.set(operation.itemId, operation.intendedItem)
      } else if (operation.kind === 'softDeleteItem') {
        byId.delete(operation.itemId)
      } else if (operation.kind === 'updateItem') {
        const existing = byId.get(operation.itemId)
        if (existing) {
          byId.set(operation.itemId, {
            ...existing,
            ...operation.changes,
            updatedAt: operation.intendedItem.updatedAt,
          })
        }
      }
    }

    return [...byId.values()].filter((item) => item.deletedAt === null)
  }
}
