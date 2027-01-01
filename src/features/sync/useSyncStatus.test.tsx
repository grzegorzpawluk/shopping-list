import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type {
  ListRepository,
  RepositorySyncStatus,
} from '../../data/repository'
import { SyncStatusIndicator } from './SyncStatusIndicator'
import { useSyncStatus } from './useSyncStatus'

function createRepository(status: RepositorySyncStatus) {
  let publish: ((nextStatus: RepositorySyncStatus) => void) | undefined
  const unsubscribe = vi.fn()
  const repository: ListRepository = {
    initialize: async () => undefined,
    subscribeSyncStatus(callback: (nextStatus: RepositorySyncStatus) => void) {
      publish = callback
      callback(status)
      return unsubscribe
    },
    getItems: async () => [],
    getCategories: async () => [],
    subscribeItems: () => unsubscribe,
    subscribeCategories: () => unsubscribe,
    upsertItem: async () => undefined,
    updateItem: async () => undefined,
    updateItems: async () => undefined,
    getPendingItemConflicts: async () => [],
    subscribePendingItemConflicts: () => () => undefined,
    discardPendingItemConflict: async () => undefined,
    mergeItems: async () => undefined,
    softDeleteItem: async () => undefined,
    upsertCategory: async () => undefined,
    softDeleteCategory: async () => undefined,
    bulkApply: async () => undefined,
  }

  return {
    repository,
    publish(nextStatus: RepositorySyncStatus) {
      publish?.(nextStatus)
    },
    unsubscribe,
  }
}

const localStatus: RepositorySyncStatus = {
  mode: 'local',
  state: 'local',
  hasPendingChanges: false,
  lastConfirmedAt: null,
}

const synchronizedStatus: RepositorySyncStatus = {
  mode: 'shared',
  state: 'synchronized',
  hasPendingChanges: false,
  lastConfirmedAt: 123,
}

const synchronizingStatus: RepositorySyncStatus = {
  mode: 'shared',
  state: 'synchronizing',
  hasPendingChanges: false,
  lastConfirmedAt: null,
}

const pendingStatus: RepositorySyncStatus = {
  mode: 'shared',
  state: 'pending',
  hasPendingChanges: true,
  lastConfirmedAt: 123,
}

describe('useSyncStatus', () => {
  it('renders synchronized and pending states from repository updates', () => {
    const source = createRepository(synchronizingStatus)
    render(<SyncStatusIndicator repository={source.repository} />)

    expect(screen.getByText('Synchronizowanie…')).toBeVisible()
    act(() => source.publish(synchronizedStatus))
    expect(screen.getByText('Zsynchronizowano')).toBeVisible()
    act(() => source.publish(pendingStatus))
    expect(screen.getByText('Oczekujące zmiany')).toBeVisible()
  })

  it('discards the previous repository status and unsubscribes when the repository changes', async () => {
    const first = createRepository(synchronizedStatus)
    const second = createRepository(localStatus)
    const { result, rerender } = renderHook(
      ({ repository }: { repository: ListRepository }) =>
        useSyncStatus(repository),
      { initialProps: { repository: first.repository } },
    )

    await waitFor(() => expect(result.current.state).toBe('synchronized'))
    rerender({ repository: second.repository })

    expect(first.unsubscribe).toHaveBeenCalledOnce()
    await waitFor(() => expect(result.current.state).toBe('local'))
    act(() => first.publish(localStatus))
    expect(result.current.state).toBe('local')
  })

  it('cleans up the status subscription on unmount', () => {
    const source = createRepository(localStatus)
    const { unmount } = renderHook(() => useSyncStatus(source.repository))

    unmount()

    expect(source.unsubscribe).toHaveBeenCalledOnce()
  })
})
