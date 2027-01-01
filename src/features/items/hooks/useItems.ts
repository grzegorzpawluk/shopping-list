import { useCallback } from 'react'
import type { Item } from '../../../data/types'
import { listRepository } from '../../../data/repositoryInstance'
import type { ListRepository } from '../../../data/repository'
import { useRepositoryQuery } from '../../useRepositoryQuery'

export function useItems(repository: ListRepository = listRepository): {
  data: Item[] | undefined
  error: unknown
  hasError: boolean
  isLoading: boolean
} {
  const subscribe = useCallback(
    (callback: (items: Item[]) => void, onError: (error: unknown) => void) =>
      repository.subscribeItems(
        (items) =>
          callback(items.filter((item) => item.deletedAt === null)),
        onError,
      ),
    [repository],
  )

  return useRepositoryQuery(
    repository,
    subscribe,
  )
}
