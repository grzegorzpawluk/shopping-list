import { useMemo } from 'react'
import { listRepository } from '../data/repositoryInstance'
import type { ListRepository } from '../data/repository'

export function useActions(repository: ListRepository = listRepository) {
  return useMemo(
    () => ({
      upsertItem: (item: Parameters<ListRepository['upsertItem']>[0]) =>
        repository.upsertItem(item),
      updateItem: (
        id: Parameters<ListRepository['updateItem']>[0],
        changes: Parameters<ListRepository['updateItem']>[1],
      ) => repository.updateItem(id, changes),
      updateItems: (
        updates: Parameters<ListRepository['updateItems']>[0],
      ) => repository.updateItems(updates),
      mergeItems: (
        keepId: Parameters<ListRepository['mergeItems']>[0],
        removeId: Parameters<ListRepository['mergeItems']>[1],
      ) => repository.mergeItems(keepId, removeId),
      softDeleteItem: (id: string) => repository.softDeleteItem(id),
      upsertCategory: (
        category: Parameters<ListRepository['upsertCategory']>[0],
      ) => repository.upsertCategory(category),
      softDeleteCategory: (id: string) => repository.softDeleteCategory(id),
      bulkApply: (changes: Parameters<ListRepository['bulkApply']>[0]) =>
        repository.bulkApply(changes),
    }),
    [repository],
  )
}
