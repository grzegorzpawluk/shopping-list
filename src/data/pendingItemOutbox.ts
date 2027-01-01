import type { ShoppingListDatabase } from './db'
import Dexie from 'dexie'
import type { ItemChanges } from './repository'
import type { Item, PendingItemOperation } from './types'

export type PendingItemConflict = PendingItemOperation & {
  status: 'conflict'
  serverItem: Item
}

function applyChanges(item: Item, changes: ItemChanges): Item {
  return { ...item, ...changes }
}

export class PendingItemOutbox {
  private readonly database: ShoppingListDatabase

  constructor(database: ShoppingListDatabase) {
    this.database = database
  }

  async enqueueCreate(
    accountId: string,
    householdId: string,
    item: Item,
  ): Promise<PendingItemOperation> {
    const operation: PendingItemOperation = {
      operationId: crypto.randomUUID(),
      accountId,
      householdId,
      kind: 'createItem',
      itemId: item.id,
      changes: {},
      expectedRevision: 0,
      baseItem: item,
      intendedItem: item,
      status: 'pending',
      sequence: await this.nextSequence(accountId, householdId),
      createdAt: Date.now(),
      lastAttemptAt: null,
      lastErrorCode: null,
    }
    await this.database.pendingItemOperations.put(operation)
    return operation
  }

  async enqueueUpdate(
    accountId: string,
    householdId: string,
    itemId: string,
    changes: ItemChanges,
    expectedRevision: number,
    baseItem: Item | undefined,
  ): Promise<PendingItemOperation> {
    const fallbackBase: Item = baseItem ?? {
      id: itemId,
      name: '',
      qty: 0,
      unit: 'szt',
      categoryId: '',
      checked: false,
      recurring: false,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      revision: 0,
    }
    const pending = await this.database.pendingItemOperations
      .where('[accountId+householdId+status]')
      .equals([accountId, householdId, 'pending'])
      .sortBy('sequence')
    const existingForItem = pending.find(
      (operation) =>
        operation.itemId === itemId &&
        (operation.kind === 'createItem' ||
          (operation.kind === 'updateItem' &&
            operation.expectedRevision === expectedRevision)),
    )
    if (existingForItem) {
      const intendedItem = applyChanges(
        existingForItem.intendedItem,
        changes,
      )
      const coalesced: PendingItemOperation = {
        ...existingForItem,
        intendedItem,
        changes:
          existingForItem.kind === 'createItem'
            ? existingForItem.changes
            : { ...existingForItem.changes, ...changes },
        lastAttemptAt: null,
        lastErrorCode: null,
      }
      await this.database.pendingItemOperations.put(coalesced)
      return coalesced
    }
    const operation: PendingItemOperation = {
      operationId: crypto.randomUUID(),
      accountId,
      householdId,
      kind: 'updateItem',
      itemId,
      changes,
      expectedRevision,
      baseItem: fallbackBase,
      intendedItem: applyChanges(fallbackBase, changes),
      status: 'pending',
      sequence: await this.nextSequence(accountId, householdId),
      createdAt: Date.now(),
      lastAttemptAt: null,
      lastErrorCode: null,
    }
    await this.database.pendingItemOperations.put(operation)
    return operation
  }

  async enqueueSoftDelete(
    accountId: string,
    householdId: string,
    baseItem: Item,
  ): Promise<PendingItemOperation | null> {
    const pending = await this.database.pendingItemOperations
      .where('[accountId+householdId+status]')
      .equals([accountId, householdId, 'pending'])
      .sortBy('sequence')
    const operationsForItem = pending.filter(
      (operation) => operation.itemId === baseItem.id,
    )
    const pendingCreate = operationsForItem.find(
      (operation) => operation.kind === 'createItem',
    )
    if (pendingCreate) {
      await this.database.pendingItemOperations.delete(
        pendingCreate.operationId,
      )
      return null
    }
    if (operationsForItem.length > 0) {
      const ordered = [...operationsForItem].sort(
        (first, second) => first.sequence - second.sequence,
      )
      const first = ordered[0]
      const intendedItem = {
        ...first.intendedItem,
        deletedAt: Date.now(),
      }
      const coalesced: PendingItemOperation = {
        ...first,
        kind: 'softDeleteItem',
        changes: { deletedAt: intendedItem.deletedAt },
        intendedItem,
        status: 'pending',
        lastAttemptAt: null,
        lastErrorCode: null,
      }
      await this.database.pendingItemOperations.put(coalesced)
      for (const operation of ordered.slice(1)) {
        await this.database.pendingItemOperations.delete(
          operation.operationId,
        )
      }
      return coalesced
    }
    const operation: PendingItemOperation = {
      operationId: crypto.randomUUID(),
      accountId,
      householdId,
      kind: 'softDeleteItem',
      itemId: baseItem.id,
      changes: { deletedAt: Date.now() },
      expectedRevision: baseItem.revision ?? 0,
      baseItem,
      intendedItem: {
        ...baseItem,
        deletedAt: Date.now(),
      },
      status: 'pending',
      sequence: await this.nextSequence(accountId, householdId),
      createdAt: Date.now(),
      lastAttemptAt: null,
      lastErrorCode: null,
    }
    await this.database.pendingItemOperations.put(operation)
    return operation
  }

  async getPending(
    accountId: string,
    householdId: string,
  ): Promise<PendingItemOperation[]> {
    return this.database.pendingItemOperations
      .where('[accountId+householdId+status]')
      .equals([accountId, householdId, 'pending'])
      .sortBy('sequence')
  }

  async getConflicts(
    accountId: string,
    householdId: string,
  ): Promise<PendingItemConflict[]> {
    const operations = await this.database.pendingItemOperations
      .where('[accountId+householdId+status]')
      .equals([accountId, householdId, 'conflict'])
      .sortBy('sequence')
    return operations.flatMap((operation) =>
      operation.serverItem
        ? [
            {
              ...operation,
              status: 'conflict' as const,
              serverItem: operation.serverItem,
            },
          ]
        : [],
    )
  }

  subscribeConflicts(
    accountId: string,
    householdId: string,
    callback: (conflicts: PendingItemConflict[]) => void,
  ): () => void {
    const subscription = Dexie.liveQuery(() =>
      this.getConflicts(accountId, householdId),
    ).subscribe(callback, (error) => {
      console.error('Failed to observe pending item conflicts', error)
    })
    return () => subscription.unsubscribe()
  }

  async markSucceeded(operationId: string): Promise<void> {
    await this.database.pendingItemOperations.delete(operationId)
  }

  async markConflict(
    operationId: string,
    serverItem: Item,
    errorCode: string | null,
  ): Promise<PendingItemConflict> {
    const operation = await this.database.pendingItemOperations.get(operationId)
    if (!operation) {
      throw new Error(`Pending item operation "${operationId}" was not found.`)
    }
    const conflicted: PendingItemOperation = {
      ...operation,
      serverItem,
      status: 'conflict',
      lastAttemptAt: Date.now(),
      lastErrorCode: errorCode,
    }
    await this.database.pendingItemOperations.put(conflicted)
    return { ...conflicted, status: 'conflict', serverItem }
  }

  async markAttempt(
    operationId: string,
    errorCode: string | null,
  ): Promise<void> {
    await this.database.pendingItemOperations.update(operationId, {
      lastAttemptAt: Date.now(),
      lastErrorCode: errorCode,
    })
  }

  async discardConflict(operationId: string): Promise<void> {
    const operation = await this.database.pendingItemOperations.get(operationId)
    if (operation?.status !== 'conflict') {
      return
    }
    await this.database.pendingItemOperations.delete(operationId)
  }

  private async nextSequence(
    accountId: string,
    householdId: string,
  ): Promise<number> {
    const operations = await this.database.pendingItemOperations
      .where('[accountId+householdId+status]')
      .equals([accountId, householdId, 'pending'])
      .sortBy('sequence')
    return (
      operations.reduce(
        (latest, operation) => Math.max(latest, operation.sequence),
        0,
      ) + 1
    )
  }
}
