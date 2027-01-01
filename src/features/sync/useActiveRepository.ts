import { useEffect, useState } from 'react'
import { FirestoreRepository } from '../../data/firestoreRepository'
import { listRepository } from '../../data/repositoryInstance'
import type { ListRepository } from '../../data/repository'
import type { AuthState } from './useAuth'

function getErrorCode(error: unknown): string {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : 'unknown'
}

export function useActiveRepository(
  auth: AuthState,
  injectedRepository?: ListRepository,
  onInitializationError?: (error: unknown) => void,
): ListRepository {
  const householdId =
    auth.status === 'authenticated' ? auth.user.householdId : undefined
  const [sharedRepository, setSharedRepository] = useState<{
    householdId: string
    repository: ListRepository
  }>()

  useEffect(() => {
    if (injectedRepository || auth.status !== 'authenticated' || !householdId) {
      return
    }

    let active = true
    void import('../../data/firebase')
      .then(async (firebaseServices) => {
        const firestore = await firebaseServices.getFirebaseFirestore()
        if (active) {
          setSharedRepository({
            householdId,
            repository: new FirestoreRepository(firestore, householdId),
          })
        }
      })
      .catch((error: unknown) => {
        if (active) {
          console.error('Failed to initialize shared repository', {
            code: getErrorCode(error),
          })
          onInitializationError?.(error)
        }
      })

    return () => {
      active = false
    }
  }, [auth.status, householdId, injectedRepository, onInitializationError])

  if (injectedRepository) {
    return injectedRepository
  }
  if (auth.status !== 'authenticated') {
    return listRepository
  }
  if (
    sharedRepository &&
    sharedRepository.householdId === householdId
  ) {
    return sharedRepository.repository
  }
  return listRepository
}
