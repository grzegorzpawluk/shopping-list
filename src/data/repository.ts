import type { Category, Item } from './types'

export type RepositoryErrorHandler = (error: unknown) => void

export interface ListRepository {
  initialize(): Promise<void>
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
  softDeleteItem(id: string): Promise<void>
  upsertCategory(category: Category): Promise<void>
  softDeleteCategory(id: string): Promise<void>
  bulkApply(changes: { items?: Item[]; categories?: Category[] }): Promise<void>
}
