import type { Category, Item } from './types'

export type RepositoryErrorHandler = (error: unknown) => void
export type RepositorySyncStatus =
  | {
      mode: 'local'
      state: 'local'
      hasPendingChanges: false
      lastConfirmedAt: null
    }
  | {
      mode: 'shared'
      state: 'synchronizing' | 'pending' | 'synchronized'
      hasPendingChanges: boolean
      lastConfirmedAt: number | null
    }

export type ItemChanges = Partial<
  Pick<
    Item,
    | 'name'
    | 'qty'
    | 'unit'
    | 'categoryId'
    | 'checked'
    | 'recurring'
    | 'deletedAt'
  >
>

export interface ItemUpdate {
  id: string
  changes: ItemChanges
  expectedRevision: number
}

export class ItemRevisionConflictError extends Error {
  readonly id: string
  readonly expectedRevision: number
  readonly serverRevision: number

  constructor(id: string, expectedRevision: number, serverRevision: number) {
    super('Item revision conflict.')
    this.name = 'ItemRevisionConflictError'
    this.id = id
    this.expectedRevision = expectedRevision
    this.serverRevision = serverRevision
  }
}

export interface ListRepository {
  initialize(): Promise<void>
  subscribeSyncStatus(
    callback: (status: RepositorySyncStatus) => void,
  ): () => void
  getItems(): Promise<Item[]>
  getCategories(): Promise<Category[]>
  subscribeItems(
    callback: (items: Item[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void
  subscribeCategories(
    callback: (categories: Category[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void
  upsertItem(item: Item): Promise<void>
  updateItem(
    id: string,
    changes: ItemChanges,
    expectedRevision: number,
  ): Promise<void>
  updateItems(updates: ItemUpdate[]): Promise<void>
  mergeItems(keepId: string, removeId: string): Promise<void>
  softDeleteItem(id: string, expectedRevision: number): Promise<void>
  upsertCategory(category: Category): Promise<void>
  softDeleteCategory(id: string): Promise<void>
  bulkApply(changes: { items?: Item[]; categories?: Category[] }): Promise<void>
}
