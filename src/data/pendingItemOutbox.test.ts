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
  it('persists ordered updates and survives repository recreation', async () => {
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
    ).resolves.toHaveLength(2)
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
