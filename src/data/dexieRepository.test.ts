import { waitFor } from '@testing-library/react'
import Dexie from 'dexie'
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
  revision: 1,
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
    await repository.softDeleteItem(item.id, 1)

    const [deletedItem] = await repository.getItems()
    expect(deletedItem).toMatchObject({
      id: item.id,
      deletedAt: expect.any(Number),
    })
  })

  it('partially updates fields and keeps unrelated values', async () => {
    await repository.upsertItem(item)
    await repository.updateItem(item.id, { checked: true }, 1)

    await expect(repository.getItems()).resolves.toMatchObject([
      {
        ...item,
        checked: true,
        updatedAt: expect.any(Number),
        revision: 2,
      },
    ])
  })

  it('rejects an edit with a stale base revision', async () => {
    await repository.upsertItem(item)

    await expect(
      repository.updateItem(item.id, { checked: true }, 0),
    ).rejects.toMatchObject({
      name: 'ItemRevisionConflictError',
      expectedRevision: 0,
      serverRevision: 1,
    })
  })

  it('merges active duplicate quantities and soft-deletes the removed record', async () => {
    const keep = { ...item, name: ' Mléko ', qty: 1, checked: true }
    const remove = {
      ...item,
      id: 'item-2',
      name: 'Mleko',
      qty: 500,
      unit: 'ml' as const,
      categoryId: 'other-category',
    }
    await repository.upsertItem(keep)
    await repository.upsertItem(remove)

    await repository.mergeItems(keep.id, remove.id)

    await expect(repository.getItems()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: keep.id,
          qty: 1.5,
          checked: false,
          categoryId: keep.categoryId,
        }),
        expect.objectContaining({
          id: remove.id,
          deletedAt: expect.any(Number),
          categoryId: remove.categoryId,
        }),
      ]),
    )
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

    await waitFor(() => expect(receivedCategories.at(-1)).toHaveLength(9))
    await repository.upsertCategory({
      id: 'category-custom',
      name: 'Mrożonki',
      order: 9,
      updatedAt: 1,
      deletedAt: null,
    })
    await expect(repository.getCategories()).resolves.toHaveLength(10)
    await waitFor(() => {
      expect(onError).not.toHaveBeenCalled()
      expect(receivedCategories.at(-1)).toHaveLength(10)
    })
    expect(onError).not.toHaveBeenCalled()

    unsubscribe()
  })

  it('seeds default categories without duplicating them', async () => {
    const initialCategories = await repository.getCategories()

    expect(initialCategories.map(({ name }) => name)).toContain(
      'Konserwy i przetwory',
    )
    await seedDefaultCategories(database)

    await expect(repository.getCategories()).resolves.toEqual(initialCategories)
  })

  it('adds the new default category when upgrading an existing database', async () => {
    const legacyDatabase = new Dexie(database.name)
    legacyDatabase.version(1).stores({
      items:
        'id, categoryId, checked, recurring, createdAt, updatedAt, deletedAt',
      categories: 'id, name, order, updatedAt, deletedAt',
    })
    await legacyDatabase.open()
    await legacyDatabase.table<Category, string>('categories').bulkAdd([
      {
        id: 'legacy-other',
        name: 'Inne',
        order: 0,
        updatedAt: 1,
        deletedAt: null,
      },
      {
        id: 'legacy-custom',
        name: 'Mrożonki',
        order: 7,
        updatedAt: 2,
        deletedAt: null,
      },
    ])
    legacyDatabase.close()

    await repository.initialize()

    const categories = await repository.getCategories()
    expect(categories).toEqual(
      expect.arrayContaining([
        {
          id: 'legacy-other',
          name: 'Inne',
          order: 0,
          updatedAt: 1,
          deletedAt: null,
        },
        {
          id: 'legacy-custom',
          name: 'Mrożonki',
          order: 7,
          updatedAt: 2,
          deletedAt: null,
        },
        expect.objectContaining({
          name: 'Konserwy i przetwory',
          order: 8,
          deletedAt: null,
        }),
      ]),
    )
    expect(categories).toHaveLength(3)
  })
})
