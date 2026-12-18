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
  return useRepositoryQuery(
    repository,
    async () =>
      (await repository.getItems()).filter((item) => item.deletedAt === null),
    [repository],
  )
}
