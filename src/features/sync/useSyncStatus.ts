import { useEffect, useState } from 'react'
import { DexieRepository } from '../../data/dexieRepository'
import type {
  ListRepository,
  RepositorySyncStatus,
} from '../../data/repository'

function initialStatus(repository: ListRepository): RepositorySyncStatus {
  if (repository instanceof DexieRepository) {
    return {
      mode: 'local',
      state: 'local',
      hasPendingChanges: false,
      lastConfirmedAt: null,
    }
  }

  return {
    mode: 'shared',
    state: 'synchronizing',
    hasPendingChanges: false,
    lastConfirmedAt: null,
  }
}

export function useSyncStatus(
  repository: ListRepository,
): RepositorySyncStatus {
  const [observed, setObserved] = useState<{
    repository: ListRepository
    status: RepositorySyncStatus
  }>()

  useEffect(() => {
    let active = true
    const unsubscribe = repository.subscribeSyncStatus((status) => {
      if (active) {
        setObserved({ repository, status })
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [repository])

  return observed?.repository === repository
    ? observed.status
    : initialStatus(repository)
}
