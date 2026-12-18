import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import type { ListRepository } from '../data/repository'

export interface RepositoryQuery<T> {
  data: T | undefined
  error: unknown
  hasError: boolean
  isLoading: boolean
}

interface QueryResult<T> {
  data: T | undefined
  error: unknown
  hasError: boolean
}

export function useRepositoryQuery<T>(
  repository: ListRepository,
  query: () => Promise<T>,
  dependencies: unknown[],
): RepositoryQuery<T> {
  const [initialization, setInitialization] = useState<
    | { repository: ListRepository; status: 'ready' }
    | { repository: ListRepository; status: 'error'; error: unknown }
  >()

  useEffect(() => {
    let active = true

    void repository.initialize().then(
      () => {
        if (active) {
          setInitialization({ repository, status: 'ready' })
        }
      },
      (error: unknown) => {
        if (active) {
          setInitialization({ repository, status: 'error', error })
        }
      },
    )

    return () => {
      active = false
    }
  }, [repository])

  const isInitialized =
    initialization?.repository === repository &&
    initialization.status === 'ready'
  const initializationFailed =
    initialization?.repository === repository &&
    initialization.status === 'error'
  const initializationError = initializationFailed
    ? initialization.error
    : undefined
  const result = useLiveQuery(async (): Promise<QueryResult<T>> => {
    if (!isInitialized) {
      return { data: undefined, error: undefined, hasError: false }
    }

    try {
      return { data: await query(), error: undefined, hasError: false }
    } catch (error: unknown) {
      return { data: undefined, error, hasError: true }
    }
  }, [...dependencies, isInitialized])

  return {
    data: result?.data,
    error: initializationFailed ? initializationError : result?.error,
    hasError: initializationFailed || result?.hasError === true,
    isLoading:
      (!isInitialized && !initializationFailed) ||
      (isInitialized && result === undefined),
  }
}
