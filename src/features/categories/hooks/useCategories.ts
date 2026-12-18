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
  return useRepositoryQuery(
    repository,
    async () =>
      (await repository.getCategories()).filter(
        (category) => category.deletedAt === null,
      ),
    [repository],
  )
}
