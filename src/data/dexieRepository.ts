import Dexie, { type Subscription } from 'dexie'
import type {
  ItemChanges,
  ItemUpdate,
  ListRepository,
  RepositoryErrorHandler,
  RepositorySyncStatus,
} from './repository'
import type { ShoppingListDatabase } from './db'
import { mergeQty } from '../lib/duplicates'
import { normalizeName } from '../lib/normalize'
import type { Category, Item } from './types'

export class DexieRepository implements ListRepository {
  private initialization?: Promise<void>
  private readonly database: ShoppingListDatabase

  constructor(database: ShoppingListDatabase) {
    this.database = database
  }

  initialize(): Promise<void> {
    return this.ensureInitialized()
  }

  subscribeSyncStatus(
    callback: (status: RepositorySyncStatus) => void,
  ): () => void {
    callback({
      mode: 'local',
      state: 'local',
      hasPendingChanges: false,
      lastConfirmedAt: null,
    })
    return () => undefined
  }

  async getItems(): Promise<Item[]> {
    return this.database.items.toArray()
  }

  async getCategories(): Promise<Category[]> {
    return this.database.categories.toArray()
  }

  subscribeItems(
    callback: (items: Item[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    return this.subscribe(() => this.getItems(), callback, onError)
  }

  subscribeCategories(
    callback: (categories: Category[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    return this.subscribe(() => this.getCategories(), callback, onError)
  }

  async upsertItem(item: Item): Promise<void> {
    await this.ensureInitialized()
    await this.database.items.put(item)
  }

  async updateItem(id: string, changes: ItemChanges): Promise<void> {
    await this.updateItems([{ id, changes }])
  }

  async updateItems(updates: ItemUpdate[]): Promise<void> {
    await this.ensureInitialized()
    await this.database.transaction('rw', this.database.items, async () => {
      for (const { id, changes } of updates) {
        const affectedRows = await this.database.items.update(id, {
          ...changes,
          updatedAt: Date.now(),
        })

        if (affectedRows === 0) {
          throw new Error(`Cannot update item "${id}": item was not found.`)
        }
      }
    })
  }

  async mergeItems(keepId: string, removeId: string): Promise<void> {
    await this.ensureInitialized()
    await this.database.transaction('rw', this.database.items, async () => {
      const keep = await this.database.items.get(keepId)
      const remove = await this.database.items.get(removeId)

      if (
        !keep ||
        !remove ||
        keep.deletedAt !== null ||
        remove.deletedAt !== null ||
        normalizeName(keep.name) !== normalizeName(remove.name)
      ) {
        throw new Error('Cannot merge items: active duplicates were not found.')
      }

      const result = mergeQty(keep, remove)
      if (result.kind !== 'merged') {
        throw new Error('Cannot merge items with incompatible units.')
      }

      const timestamp = Date.now()
      await this.database.items.update(keepId, {
        qty: result.qty,
        checked: false,
        updatedAt: timestamp,
      })
      await this.database.items.update(removeId, {
        deletedAt: timestamp,
        updatedAt: timestamp,
      })
    })
  }

  async softDeleteItem(id: string): Promise<void> {
    await this.ensureInitialized()
    const timestamp = Date.now()
    const affectedRows = await this.database.items.update(id, {
      deletedAt: timestamp,
      updatedAt: timestamp,
    })

    if (affectedRows === 0) {
      throw new Error(`Cannot soft-delete item "${id}": item was not found.`)
    }
  }

  async upsertCategory(category: Category): Promise<void> {
    await this.ensureInitialized()
    await this.database.categories.put(category)
  }

  async softDeleteCategory(id: string): Promise<void> {
    await this.ensureInitialized()
    const timestamp = Date.now()
    const affectedRows = await this.database.categories.update(id, {
      deletedAt: timestamp,
      updatedAt: timestamp,
    })

    if (affectedRows === 0) {
      throw new Error(
        `Cannot soft-delete category "${id}": category was not found.`,
      )
    }
  }

  async bulkApply(changes: {
    items?: Item[]
    categories?: Category[]
  }): Promise<void> {
    await this.ensureInitialized()
    await this.database.transaction(
      'rw',
      this.database.items,
      this.database.categories,
      async () => {
        if (changes.items) {
          await this.database.items.bulkPut(changes.items)
        }
        if (changes.categories) {
          await this.database.categories.bulkPut(changes.categories)
        }
      },
    )
  }

  private subscribe<T>(
    query: () => Promise<T>,
    callback: (value: T) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    let subscription: Subscription | undefined
    let cancelled = false

    void this.ensureInitialized().then(() => {
      if (cancelled) {
        return
      }

      try {
        subscription = Dexie.liveQuery(query).subscribe(callback, onError)
      } catch (error: unknown) {
        onError(error)
      }
    }, onError)

    return () => {
      cancelled = true
      subscription?.unsubscribe()
    }
  }

  private ensureInitialized(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.openDatabase().catch((error: unknown) => {
        this.initialization = undefined
        throw error
      })
    }
    return this.initialization
  }

  private async openDatabase(): Promise<void> {
    await this.database.open()
  }
}
