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
  const uid = auth.status === 'authenticated' ? auth.user.uid : undefined
  const [sharedRepository, setSharedRepository] = useState<{
    householdId: string
    uid: string
    repository: ListRepository
  }>()

  useEffect(() => {
    if (injectedRepository) {
      return
    }
    if (auth.status !== 'authenticated' || !householdId || !uid) {
      return
    }

    let active = true
    void import('../../data/firebase')
      .then(async (firebaseServices) => {
        const firestore = await firebaseServices.getFirebaseFirestore()
        if (active) {
          setSharedRepository({
            householdId,
            uid,
            repository: new FirestoreRepository(firestore, householdId, uid),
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
  }, [auth.status, householdId, uid, injectedRepository, onInitializationError])

  if (injectedRepository) {
    return injectedRepository
  }
  if (auth.status !== 'authenticated') {
    return listRepository
  }
  if (
    sharedRepository &&
    sharedRepository.householdId === householdId &&
    sharedRepository.uid === uid
  ) {
    return sharedRepository.repository
  }
  return listRepository
}
