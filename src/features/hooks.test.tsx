import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from '../data/db'
import { DexieRepository } from '../data/dexieRepository'
import type { Item } from '../data/types'
import { useCategories } from './categories/hooks/useCategories'
import { useItems } from './items/hooks/useItems'
import { useActions } from './useActions'

const item: Item = {
  id: 'item-1',
  name: 'Chleb',
  qty: 1,
  unit: 'szt',
  categoryId: 'category-1',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  revision: 1,
}

describe('repository hooks', () => {
  let database: ShoppingListDatabase
  let repository: DexieRepository

  beforeEach(() => {
    database = new ShoppingListDatabase(
      `shopping-list-hooks-${Date.now()}-${Math.random()}`,
    )
    repository = new DexieRepository(database)
  })

  it('exposes live repository data and actions without deleted records', async () => {
    const { result, unmount } = renderHook(() => ({
      items: useItems(repository),
      categories: useCategories(repository),
      actions: useActions(repository),
    }))

    await waitFor(() => {
      expect(result.current.categories.isLoading).toBe(false)
      expect(result.current.categories.hasError).toBe(false)
      expect(result.current.categories.data).toHaveLength(9)
    })
    await waitFor(() => expect(result.current.items.data).toEqual([]))

    await act(async () => {
      await result.current.actions.upsertCategory({
        id: 'category-custom',
        name: 'Mrożonki',
        order: 9,
        updatedAt: 1,
        deletedAt: null,
      })
    })
    await waitFor(() => expect(result.current.categories.data).toHaveLength(10))

    await act(async () => {
      await result.current.actions.upsertItem(item)
    })
    await waitFor(() => expect(result.current.items.data).toEqual([item]))

    await act(async () => {
      await result.current.actions.softDeleteItem(item.id, item.revision ?? 1)
    })
    await waitFor(() => expect(result.current.items.data).toEqual([]))
    expect(result.current.items.hasError).toBe(false)

    unmount()
    await database.delete()
  })
})
