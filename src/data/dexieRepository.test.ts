import { waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShoppingListDatabase } from './db'
import { DexieRepository } from './dexieRepository'
import { seedDefaultCategories } from './seed'
import type { Category, Item } from './types'

let database: ShoppingListDatabase
let repository: DexieRepository

const item: Item = {
  id: 'item-1',
  name: 'Mleko',
  qty: 1,
  unit: 'l',
  categoryId: 'category-1',
  checked: false,
  recurring: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
}

beforeEach(() => {
  database = new ShoppingListDatabase(
    `shopping-list-test-${Date.now()}-${Math.random()}`,
  )
  repository = new DexieRepository(database)
})

afterEach(async () => {
  await database.delete()
})

describe('DexieRepository', () => {
  it('upserts items', async () => {
    await repository.upsertItem(item)

    await expect(repository.getItems()).resolves.toEqual([item])
  })

  it('soft-deletes items without removing their records', async () => {
    await repository.upsertItem(item)
    await repository.softDeleteItem(item.id)

    const [deletedItem] = await repository.getItems()
    expect(deletedItem).toMatchObject({
      id: item.id,
      deletedAt: expect.any(Number),
    })
  })

  it('updates item subscribers and reports subscription errors', async () => {
    const receivedItems: Item[][] = []
    const onError = vi.fn()
    const unsubscribe = repository.subscribeItems(
      (items) => receivedItems.push(items),
      onError,
    )

    await repository.getItems()
    await waitFor(() => expect(receivedItems.at(-1)).toEqual([]))
    await repository.upsertItem(item)
    await waitFor(() => expect(receivedItems.at(-1)).toEqual([item]))
    expect(onError).not.toHaveBeenCalled()

    unsubscribe()
  })

  it('updates category subscribers', async () => {
    await repository.getCategories()
    const receivedCategories: Category[][] = []
    const onError = vi.fn()
    const unsubscribe = repository.subscribeCategories(
      (categories) => receivedCategories.push(categories),
      onError,
    )

    await waitFor(() => expect(receivedCategories.at(-1)).toHaveLength(8))
    await repository.upsertCategory({
      id: 'category-custom',
      name: 'Mrożonki',
      order: 8,
      updatedAt: 1,
      deletedAt: null,
    })
    await expect(repository.getCategories()).resolves.toHaveLength(9)
    await waitFor(() => {
      expect(onError).not.toHaveBeenCalled()
      expect(receivedCategories.at(-1)).toHaveLength(9)
    })
    expect(onError).not.toHaveBeenCalled()

    unsubscribe()
  })

  it('seeds default categories without duplicating them', async () => {
    const initialCategories = await repository.getCategories()

    await seedDefaultCategories(database)

    await expect(repository.getCategories()).resolves.toEqual(initialCategories)
  })
})
