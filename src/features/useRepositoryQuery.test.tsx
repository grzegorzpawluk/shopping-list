import { act, renderHook, waitFor } from '@testing-library/react'
import { useCallback } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ListRepository } from '../data/repository'
import type { Item } from '../data/types'
import { useRepositoryQuery } from './useRepositoryQuery'

function createRepository() {
  let publishItems: ((items: Item[]) => void) | undefined
  const unsubscribe = vi.fn()
  const repository: ListRepository = {
    initialize: vi.fn(async () => undefined),
    subscribeSyncStatus: vi.fn((callback) => {
      callback({
        mode: 'local',
        state: 'local',
        hasPendingChanges: false,
        lastConfirmedAt: null,
      })
      return () => undefined
    }),
    getItems: vi.fn(async () => []),
    getCategories: vi.fn(async () => []),
    subscribeItems: vi.fn((callback) => {
      publishItems = callback
      return unsubscribe
    }),
    subscribeCategories: vi.fn(() => unsubscribe),
    upsertItem: vi.fn(async () => undefined),
    updateItem: vi.fn(async () => undefined),
    updateItems: vi.fn(async () => undefined),
    getPendingItemConflicts: vi.fn(async () => []),
    subscribePendingItemConflicts: vi.fn(() => () => undefined),
    discardPendingItemConflict: vi.fn(async () => undefined),
    mergeItems: vi.fn(async () => undefined),
    softDeleteItem: vi.fn(async () => undefined),
    upsertCategory: vi.fn(async () => undefined),
    softDeleteCategory: vi.fn(async () => undefined),
    bulkApply: vi.fn(async () => undefined),
  }

  return {
    repository,
    publish(items: Item[]) {
      publishItems?.(items)
    },
    unsubscribe,
  }
}

const item = (id: string): Item => ({
  id,
  name: id,
  qty: 1,
  unit: 'szt',
  categoryId: 'default-other',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
})

describe('useRepositoryQuery', () => {
  it('clears the previous repository data and unsubscribes during a switch', async () => {
    const first = createRepository()
    const second = createRepository()
    const { result, rerender } = renderHook(
      ({ repository }: { repository: ListRepository }) => {
        const subscribe = useCallback(
          (
            callback: (items: Item[]) => void,
            onError: (error: unknown) => void,
          ) => repository.subscribeItems(callback, onError),
          [repository],
        )
        return useRepositoryQuery<Item[]>(repository, subscribe)
      },
      { initialProps: { repository: first.repository } },
    )

    await waitFor(() =>
      expect(first.repository.subscribeItems).toHaveBeenCalledOnce(),
    )
    const oldHouseholdItems = [item('old-household-item')]
    act(() => first.publish(oldHouseholdItems))
    await waitFor(() => expect(result.current.data).toEqual(oldHouseholdItems))

    rerender({ repository: second.repository })

    expect(result.current.data).toBeUndefined()
    expect(first.unsubscribe).toHaveBeenCalledOnce()
    await waitFor(() =>
      expect(second.repository.subscribeItems).toHaveBeenCalledOnce(),
    )
    const newHouseholdItems = [item('new-household-item')]
    act(() => second.publish(newHouseholdItems))
    await waitFor(() => expect(result.current.data).toEqual(newHouseholdItems))
    expect(result.current.data).not.toContainEqual(oldHouseholdItems[0])
  })
})
