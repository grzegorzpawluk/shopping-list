import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShoppingListDatabase } from './db'
import { PendingItemOutbox } from './pendingItemOutbox'
import type { Item } from './types'

let database: ShoppingListDatabase
let outbox: PendingItemOutbox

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

beforeEach(() => {
  database = new ShoppingListDatabase(
    `shopping-list-outbox-test-${Date.now()}-${Math.random()}`,
  )
  outbox = new PendingItemOutbox(database)
})

afterEach(async () => {
  await database.delete()
})

describe('PendingItemOutbox', () => {
  it('coalesces multiple edits of the same product', async () => {
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 3 },
      item.revision!,
      item,
    )
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { checked: true },
      item.revision!,
      item,
    )

    await expect(
      outbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        kind: 'updateItem',
        itemId: item.id,
        changes: { qty: 3, checked: true },
        intendedItem: { ...item, qty: 3, checked: true },
      }),
    ])
  })

  it('coalesces create followed by edit', async () => {
    await outbox.enqueueCreate('account-1', 'household-1', item)
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 4 },
      0,
      item,
    )

    await expect(
      outbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        kind: 'createItem',
        itemId: item.id,
        intendedItem: { ...item, qty: 4 },
      }),
    ])
  })

  it('cancels create followed by delete', async () => {
    await outbox.enqueueCreate('account-1', 'household-1', item)
    await outbox.enqueueSoftDelete('account-1', 'household-1', item)

    await expect(
      outbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual([])
  })

  it('coalesces edit followed by delete', async () => {
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 5 },
      item.revision!,
      item,
    )
    await outbox.enqueueSoftDelete('account-1', 'household-1', item)

    await expect(
      outbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        kind: 'softDeleteItem',
        itemId: item.id,
        intendedItem: expect.objectContaining({
          qty: 5,
          deletedAt: expect.any(Number),
        }),
      }),
    ])
  })

  it('keeps delete then recreate as a distinct product identity', async () => {
    await outbox.enqueueSoftDelete('account-1', 'household-1', item)
    const recreated = { ...item, id: 'item-recreated', name: 'Mleko nowy' }
    await outbox.enqueueCreate('account-1', 'household-1', recreated)

    await expect(
      outbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'softDeleteItem',
          itemId: item.id,
        }),
        expect.objectContaining({
          kind: 'createItem',
          itemId: recreated.id,
        }),
      ]),
    )
  })

  it('persists stable independent creation operations', async () => {
    const first = await outbox.enqueueCreate(
      'account-1',
      'household-1',
      item,
    )
    const secondItem = { ...item, id: 'item-2', name: 'Chleb' }
    const second = await outbox.enqueueCreate(
      'account-1',
      'household-1',
      secondItem,
    )

    const reloadedOutbox = new PendingItemOutbox(database)
    await expect(
      reloadedOutbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operationId: first.operationId,
          itemId: item.id,
          kind: 'createItem',
          status: 'pending',
          intendedItem: item,
        }),
        expect.objectContaining({
          operationId: second.operationId,
          itemId: secondItem.id,
          kind: 'createItem',
          status: 'pending',
          intendedItem: secondItem,
        }),
      ]),
    )
  })

  it('preserves operation identifiers and status across retries', async () => {
    const operation = await outbox.enqueueCreate(
      'account-1',
      'household-1',
      item,
    )
    await outbox.markAttempt(
      operation.operationId,
      'unavailable',
    )

    const reloadedOutbox = new PendingItemOutbox(database)
    await expect(
      reloadedOutbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        operationId: operation.operationId,
        itemId: item.id,
        kind: 'createItem',
        lastErrorCode: 'unavailable',
      }),
    ])
  })

  it('persists coalesced updates and survives repository recreation', async () => {
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 2 },
      item.revision!,
      item,
    )
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { checked: true },
      item.revision!,
      item,
    )

    const reloadedOutbox = new PendingItemOutbox(database)
    await expect(
      reloadedOutbox.getPending('account-1', 'household-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        kind: 'updateItem',
        itemId: item.id,
        changes: { qty: 2, checked: true },
        intendedItem: { ...item, qty: 2, checked: true },
      }),
    ])
  })

  it('isolates operations by account and household', async () => {
    await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 2 },
      item.revision!,
      item,
    )
    await outbox.enqueueUpdate(
      'account-2',
      'household-2',
      item.id,
      { qty: 7 },
      item.revision!,
      item,
    )

    await expect(
      outbox.getPending('account-1', 'household-1'),
    ).resolves.toHaveLength(1)
    await expect(
      outbox.getPending('account-2', 'household-2'),
    ).resolves.toHaveLength(1)
  })

  it('preserves server and intended versions after conflict', async () => {
    const operation = await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 5 },
      item.revision!,
      item,
    )
    const serverItem = { ...item, qty: 3, revision: 3 }

    await outbox.markConflict(
      operation.operationId,
      serverItem,
      'failed-precondition',
    )

    await expect(
      outbox.getConflicts('account-1', 'household-1'),
    ).resolves.toMatchObject([
      {
        operationId: operation.operationId,
        status: 'conflict',
        baseItem: item,
        intendedItem: { ...item, qty: 5 },
        serverItem,
      },
    ])
  })

  it('removes only the explicitly discarded conflict', async () => {
    const operation = await outbox.enqueueUpdate(
      'account-1',
      'household-1',
      item.id,
      { qty: 5 },
      item.revision!,
      item,
    )
    await outbox.markConflict(
      operation.operationId,
      { ...item, qty: 3, revision: 3 },
      'failed-precondition',
    )

    await outbox.discardConflict(operation.operationId)

    await expect(
      outbox.getConflicts('account-1', 'household-1'),
    ).resolves.toEqual([])
  })
})
