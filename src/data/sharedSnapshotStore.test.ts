import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from './db'
import { SharedSnapshotStore } from './sharedSnapshotStore'
import { PendingItemOutbox } from './pendingItemOutbox'
import { SharedSnapshotRepository } from './sharedSnapshotRepository'
import type { Category, Item } from './types'

let database: ShoppingListDatabase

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
  revision: 2,
}

const category: Category = {
  id: 'category-1',
  name: 'Nabiał',
  order: 1,
  updatedAt: 1,
  deletedAt: null,
}

beforeEach(() => {
  database = new ShoppingListDatabase(
    `shopping-list-snapshot-test-${Date.now()}-${Math.random()}`,
  )
})

afterEach(async () => {
  await database.delete()
})

describe('SharedSnapshotStore', () => {
  it('persists and restores only the matching account and household', async () => {
    const store = new SharedSnapshotStore(database)
    await store.replaceConfirmed(
      'account-1',
      'household-1',
      [item],
      [category],
    )

    expect(await store.getItems('account-1', 'household-1')).toEqual([item])
    expect(await store.getCategories('account-1', 'household-1')).toEqual([
      category,
    ])
    expect(await store.getItems('account-2', 'household-1')).toEqual([])
    expect(await store.getItems('account-1', 'household-2')).toEqual([])
  })

  it('projects pending operations over an immutable snapshot', async () => {
    const store = new SharedSnapshotStore(database)
    await store.replaceConfirmed(
      'account-1',
      'household-1',
      [item],
      [category],
    )
    const outbox = new PendingItemOutbox(database)
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 3, checked: true },
      2,
      item,
    )

    const repository = new SharedSnapshotRepository(
      database,
      'account-1',
      'household-1',
    )
    expect(await repository.getItems()).toEqual([
      expect.objectContaining({ id: 'item-1', qty: 3, checked: true }),
    ])
    expect(await store.getItems('account-1', 'household-1')).toEqual([item])
  })

  it('coalesces create and soft delete without exposing a recreated personal item', async () => {
    const store = new SharedSnapshotStore(database)
    await store.replaceConfirmed(
      'account-1',
      'household-1',
      [],
      [category],
    )
    const outbox = new PendingItemOutbox(database)
    await outbox.enqueueCreate('account-1', 'household-1', item)
    await outbox.enqueueSoftDelete(
      'account-1',
      'household-1',
      item,
    )

    const repository = new SharedSnapshotRepository(
      database,
      'account-1',
      'household-1',
    )
    expect(await repository.getItems()).toEqual([])
  })

  it('blocks revoked snapshot data while preserving outbox isolation', async () => {
    const store = new SharedSnapshotStore(database)
    await store.replaceConfirmed(
      'account-1',
      'household-1',
      [item],
      [category],
    )
    const outbox = new PendingItemOutbox(database)
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 3 },
      2,
      item,
    )
    await store.block('account-1', 'household-1')

    expect(await store.getItems('account-1', 'household-1')).toEqual([])
    expect(await store.getCategories('account-1', 'household-1')).toEqual([])
    expect(
      await outbox.getPending('account-1', 'household-1'),
    ).toEqual([
      expect.objectContaining({
        accountId: 'account-1',
        householdId: 'household-1',
        intendedItem: expect.objectContaining({ qty: 3 }),
      }),
    ])
    expect(
      await outbox.getPending('account-2', 'household-1'),
    ).toEqual([])
  })

  it('does not let late server snapshot replace a revoked snapshot', async () => {
    const store = new SharedSnapshotStore(database)
    await store.replaceConfirmed(
      'account-1',
      'household-1',
      [item],
      [category],
    )
    await store.block('account-1', 'household-1')

    await store.replaceConfirmed(
      'account-1',
      'household-1',
      [{ ...item, name: 'Late stale item' }],
      [category],
    )

    expect(await store.getItems('account-1', 'household-1')).toEqual([])
  })

  it('does not restore snapshot data after account or household switch', async () => {
    const store = new SharedSnapshotStore(database)
    await store.replaceConfirmed(
      'account-a',
      'household-a',
      [item],
      [category],
    )

    expect(await store.getItems('account-b', 'household-a')).toEqual([])
    expect(await store.getItems('account-a', 'household-b')).toEqual([])
  })
})
