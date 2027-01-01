import { useEffect, useState } from 'react'
import type {
  ListRepository,
  RepositoryErrorHandler,
} from '../data/repository'

export interface RepositoryQuery<T> {
  data: T | undefined
  error: unknown
  hasError: boolean
  isLoading: boolean
}

export function useRepositoryQuery<T>(
  repository: ListRepository,
  subscribe: (
    callback: (value: T) => void,
    onError: RepositoryErrorHandler,
  ) => () => void,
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
  const [subscription, setSubscription] = useState<{
    repository: ListRepository
    data: T | undefined
    error: unknown
    hasError: boolean
  }>()

  useEffect(() => {
    if (!isInitialized) {
      return
    }

    let active = true
    let unsubscribe: (() => void) | undefined

    try {
      unsubscribe = subscribe(
        (data) => {
          if (active) {
            setSubscription({ repository, data, error: undefined, hasError: false })
          }
        },
        (error) => {
          if (active) {
            setSubscription({
              repository,
              data: undefined,
              error,
              hasError: true,
            })
          }
        },
      )
    } catch (error: unknown) {
      queueMicrotask(() => {
        if (active) {
          setSubscription({
            repository,
            data: undefined,
            error,
            hasError: true,
          })
        }
      })
    }

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [repository, isInitialized, subscribe])

  const result =
    subscription?.repository === repository ? subscription : undefined

  return {
    data: result?.data,
    error: initializationFailed ? initializationError : result?.error,
    hasError: initializationFailed || result?.hasError === true,
    isLoading:
      (!isInitialized && !initializationFailed) ||
      (isInitialized && result?.data === undefined && result?.hasError !== true),
  }
}
