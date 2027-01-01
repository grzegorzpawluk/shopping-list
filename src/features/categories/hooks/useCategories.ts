import { useCallback } from 'react'
import type { Category } from '../../../data/types'
import { listRepository } from '../../../data/repositoryInstance'
import type { ListRepository } from '../../../data/repository'
import { useRepositoryQuery } from '../../useRepositoryQuery'

export function useCategories(repository: ListRepository = listRepository): {
  data: Category[] | undefined
  error: unknown
  hasError: boolean
  isLoading: boolean
} {
  const subscribe = useCallback(
    (
      callback: (categories: Category[]) => void,
      onError: (error: unknown) => void,
    ) =>
      repository.subscribeCategories(
        (categories) =>
          callback(
            categories.filter((category) => category.deletedAt === null),
          ),
        onError,
      ),
    [repository],
  )

  return useRepositoryQuery(
    repository,
    subscribe,
  )
}
