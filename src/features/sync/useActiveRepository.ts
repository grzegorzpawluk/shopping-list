import { useEffect, useState } from 'react'
import { FirestoreRepository } from '../../data/firestoreRepository'
import { listRepository } from '../../data/repositoryInstance'
import type { ListRepository } from '../../data/repository'
import type { AuthState } from './useAuth'

export function useActiveRepository(
  auth: AuthState,
  injectedRepository?: ListRepository,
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
    void Promise.all([
      import('../../data/firebase'),
      import('firebase/firestore'),
    ]).then(async ([firebaseServices]) => {
      const firestore = await firebaseServices.getFirebaseFirestore()
      if (active) {
        setSharedRepository({
          householdId,
          repository: new FirestoreRepository(firestore, householdId),
        })
      }
    }).catch(() => undefined)

    return () => {
      active = false
    }
  }, [auth.status, householdId, injectedRepository])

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
