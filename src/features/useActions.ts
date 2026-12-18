import { useMemo } from 'react'
import { listRepository } from '../data/repositoryInstance'
import type { ListRepository } from '../data/repository'

export function useActions(repository: ListRepository = listRepository) {
  return useMemo(
    () => ({
      upsertItem: (item: Parameters<ListRepository['upsertItem']>[0]) =>
        repository.upsertItem(item),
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
