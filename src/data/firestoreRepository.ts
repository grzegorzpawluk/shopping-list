import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  waitForPendingWrites as waitForFirestoreWrites,
  type Firestore,
  type SnapshotMetadata,
  type Unsubscribe,
  type DocumentData,
} from 'firebase/firestore'
import type {
  ItemChanges,
  ItemUpdate,
  ListRepository,
  RepositoryErrorHandler,
  RepositorySyncStatus,
} from './repository'
import { ItemRevisionConflictError } from './repository'
import type { Category, Item } from './types'
import { database as shoppingDatabase, type ShoppingListDatabase } from './db'
import { PendingItemOutbox } from './pendingItemOutbox'
import { mergeQty } from '../lib/duplicates'
import { normalizeName } from '../lib/normalize'

const defaultCategoryNames = [
  'Warzywa i owoce',
  'Pieczywo',
  'Nabiał',
  'Mięso i ryby',
  'Produkty suche',
  'Konserwy i przetwory',
  'Napoje',
  'Chemia i higiena',
  'Inne',
] as const

function defaultCategoryId(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `default-${normalized}`
}

function timestampToUnixMs(value: unknown): number {
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof value.toMillis === 'function'
  ) {
    return value.toMillis()
  }
  return typeof value === 'number' ? value : 0
}

function nullableTimestampToUnixMs(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null
  }
  return timestampToUnixMs(value)
}

function itemFromFirestore(id: string, data: DocumentData): Item {
  return {
    id,
    name: data.name,
    qty: data.qty,
    unit: data.unit,
    categoryId: data.categoryId,
    checked: data.checked,
    recurring: data.recurring,
    createdAt: timestampToUnixMs(data.createdAt),
    updatedAt: timestampToUnixMs(data.updatedAt),
    deletedAt: nullableTimestampToUnixMs(data.deletedAt),
    revision: typeof data.revision === 'number' ? data.revision : 0,
  }
}

function categoryFromFirestore(id: string, data: DocumentData): Category {
  return {
    id,
    name: data.name,
    order: data.order,
    updatedAt: timestampToUnixMs(data.updatedAt),
    deletedAt: nullableTimestampToUnixMs(data.deletedAt),
  }
}

export class FirestoreRepository implements ListRepository {
  private initialization?: Promise<void>
  private readonly pendingOperations = new Set<Promise<unknown>>()
  private readonly syncStatusSubscribers = new Set<
    (status: RepositorySyncStatus) => void
  >()
  private readonly collectionSyncMetadata: {
    items?: SnapshotMetadata
    categories?: SnapshotMetadata
  } = {}
  private lastConfirmedAt: number | null = null
  private readonly firestore: Firestore
  private readonly householdId: string
  private readonly accountId: string
  private readonly outbox: PendingItemOutbox
  private outboxPending = false
  private outboxRetry?: Promise<void>

  constructor(
    firestore: Firestore,
    householdId: string,
    accountId = 'unknown',
    database: ShoppingListDatabase = shoppingDatabase,
  ) {
    this.firestore = firestore
    this.householdId = householdId
    this.accountId = accountId
    this.outbox = new PendingItemOutbox(database)
  }

  initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.seedDefaultCategories()
        .then(() => this.retryPendingItems())
        .catch((error: unknown) => {
          this.initialization = undefined
          throw error
        })
    }
    return this.initialization
  }

  subscribeSyncStatus(
    callback: (status: RepositorySyncStatus) => void,
  ): () => void {
    this.syncStatusSubscribers.add(callback)
    callback(this.getSyncStatus())
    return () => this.syncStatusSubscribers.delete(callback)
  }

  async getItems(): Promise<Item[]> {
    await this.initialize()
    const snapshot = await getDocs(this.itemsCollection())
    return snapshot.docs.map((itemDoc) =>
      itemFromFirestore(itemDoc.id, itemDoc.data()),
    )
  }

  async getCategories(): Promise<Category[]> {
    await this.initialize()
    const snapshot = await getDocs(this.categoriesCollection())
    return snapshot.docs.map((categoryDoc) =>
      categoryFromFirestore(categoryDoc.id, categoryDoc.data()),
    )
  }

  subscribeItems(
    callback: (items: Item[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    return this.subscribeCollection(
      this.itemsCollection(),
      'items',
      (documentId, data) => itemFromFirestore(documentId, data),
      callback,
      onError,
    )
  }

  subscribeCategories(
    callback: (categories: Category[]) => void,
    onError: RepositoryErrorHandler,
  ): () => void {
    return this.subscribeCollection(
      this.categoriesCollection(),
      'categories',
      (documentId, data) => categoryFromFirestore(documentId, data),
      callback,
      onError,
    )
  }

  upsertItem(item: Item): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      await runTransaction(this.firestore, async (transaction) => {
        const itemRef = doc(this.itemsCollection(), item.id)
        const snapshot = await transaction.get(itemRef)
        const existingRevision =
          snapshot.exists() && typeof snapshot.data().revision === 'number'
            ? snapshot.data().revision
            : 0
        transaction.set(
          itemRef,
          {
            name: item.name,
            qty: item.qty,
            unit: item.unit,
            categoryId: item.categoryId,
            checked: item.checked,
            recurring: item.recurring,
            createdAt: Timestamp.fromMillis(item.createdAt),
            updatedAt: serverTimestamp(),
            deletedAt: item.deletedAt === null ? null : serverTimestamp(),
            revision: snapshot.exists() ? existingRevision + 1 : 1,
          },
          { merge: true },
        )
      })
    })
  }

  updateItem(
    id: string,
    changes: ItemChanges,
    expectedRevision: number,
    baseItem?: Item,
  ): Promise<void> {
    return this.updateItems([{ id, changes, expectedRevision, baseItem }])
  }

  updateItems(updates: ItemUpdate[]): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      let conflict: ItemRevisionConflictError | null = null
      for (const update of updates) {
        const operation = await this.outbox.enqueueUpdate(
          this.accountId,
          this.householdId,
          update.id,
          update.changes,
          update.expectedRevision,
          update.baseItem,
        )
        try {
          await this.executePendingItemOperation(operation)
        } catch (error: unknown) {
          if (error instanceof ItemRevisionConflictError) {
            conflict = error
          } else {
            await this.outbox.markAttempt(
              operation.operationId,
              this.getErrorCode(error),
            )
          }
        }
      }
      if (conflict) {
        throw conflict
      }
    })
  }

  mergeItems(keepId: string, removeId: string): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      if (keepId === removeId) {
        throw new Error('Cannot merge an item with itself.')
      }

      await runTransaction(this.firestore, async (transaction) => {
        const keepRef = doc(this.itemsCollection(), keepId)
        const removeRef = doc(this.itemsCollection(), removeId)
        const [keepSnapshot, removeSnapshot] = await Promise.all([
          transaction.get(keepRef),
          transaction.get(removeRef),
        ])

        if (!keepSnapshot.exists() || !removeSnapshot.exists()) {
          throw new Error(
            'Cannot merge items: active duplicates were not found.',
          )
        }

        const keep = itemFromFirestore(keepSnapshot.id, keepSnapshot.data())
        const remove = itemFromFirestore(
          removeSnapshot.id,
          removeSnapshot.data(),
        )
        if (
          keep.deletedAt !== null ||
          remove.deletedAt !== null ||
          normalizeName(keep.name) !== normalizeName(remove.name)
        ) {
          throw new Error(
            'Cannot merge items: active duplicates were not found.',
          )
        }

        const result = mergeQty(keep, remove)
        if (result.kind !== 'merged') {
          throw new Error('Cannot merge items with incompatible units.')
        }

        transaction.update(keepRef, {
          qty: result.qty,
          checked: false,
          updatedAt: serverTimestamp(),
          revision: (keep.revision ?? 0) + 1,
        })
        transaction.update(removeRef, {
          deletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          revision: (remove.revision ?? 0) + 1,
        })
      })
    })
  }

  softDeleteItem(
    id: string,
    expectedRevision: number,
    baseItem?: Item,
  ): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      const fallbackItem: Item = baseItem ?? {
        id,
        name: '',
        qty: 0,
        unit: 'szt',
        categoryId: '',
        checked: false,
        recurring: false,
        createdAt: 0,
        updatedAt: 0,
        deletedAt: null,
        revision: expectedRevision,
      }
      const operation = await this.outbox.enqueueSoftDelete(
        this.accountId,
        this.householdId,
        fallbackItem,
      )
      await this.executePendingItemOperation(operation)
    })
  }

  upsertCategory(category: Category): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      await setDoc(
        doc(this.categoriesCollection(), category.id),
        {
          name: category.name,
          order: category.order,
          updatedAt: serverTimestamp(),
          deletedAt: category.deletedAt === null ? null : serverTimestamp(),
        },
        { merge: true },
      )
    })
  }

  softDeleteCategory(id: string): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      await updateDoc(doc(this.categoriesCollection(), id), {
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    })
  }

  bulkApply(changes: {
    items?: Item[]
    categories?: Category[]
  }): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      for (let index = 0; index < (changes.items?.length ?? 0); index += 450) {
        const chunk = changes.items!.slice(index, index + 450)
        for (const item of chunk) {
          await runTransaction(this.firestore, async (transaction) => {
            const itemRef = doc(this.itemsCollection(), item.id)
            const snapshot = await transaction.get(itemRef)
            const serverRevision =
              snapshot.exists() && typeof snapshot.data().revision === 'number'
                ? snapshot.data().revision
                : 0
            transaction.set(
              itemRef,
              {
                name: item.name,
                qty: item.qty,
                unit: item.unit,
                categoryId: item.categoryId,
                checked: item.checked,
                recurring: item.recurring,
                createdAt: Timestamp.fromMillis(item.createdAt),
                updatedAt: serverTimestamp(),
                deletedAt: item.deletedAt === null ? null : serverTimestamp(),
                revision: serverRevision + 1,
              },
              { merge: true },
            )
          })
        }
      }

      for (
        let index = 0;
        index < (changes.categories?.length ?? 0);
        index += 450
      ) {
        const batch = writeBatch(this.firestore)
        const chunk = changes.categories!.slice(index, index + 450)
        for (const category of chunk) {
          batch.set(
            doc(this.categoriesCollection(), category.id),
            {
              name: category.name,
              order: category.order,
              updatedAt: serverTimestamp(),
              deletedAt: category.deletedAt === null ? null : serverTimestamp(),
            },
            { merge: true },
          )
        }
        await batch.commit()
      }
    })
  }

  async getPendingItemConflicts() {
    await this.initialize()
    return this.outbox.getConflicts(this.accountId, this.householdId)
  }

  async discardPendingItemConflict(operationId: string): Promise<void> {
    await this.initialize()
    await this.outbox.discardConflict(operationId)
  }

  subscribePendingItemConflicts(
    callback: (
      conflicts: import('./pendingItemOutbox').PendingItemConflict[],
    ) => void,
  ): () => void {
    return this.outbox.subscribeConflicts(
      this.accountId,
      this.householdId,
      callback,
    )
  }

  private getErrorCode(error: unknown): string | null {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as { code?: unknown }).code === 'string'
    ) {
      return (error as { code: string }).code
    }
    return null
  }

  private async executePendingItemOperation(
    operation: import('./types').PendingItemOperation,
  ): Promise<void> {
    try {
      await runTransaction(this.firestore, async (transaction) => {
        const itemRef = doc(this.itemsCollection(), operation.itemId)
        const snapshot = await transaction.get(itemRef)
        if (!snapshot.exists()) {
          throw new Error(
            `Cannot update item "${operation.itemId}": item was not found.`,
          )
        }
        const serverItem = itemFromFirestore(snapshot.id, snapshot.data())
        const serverRevision = serverItem.revision ?? 0
        if (serverRevision !== operation.expectedRevision) {
          throw new ItemRevisionConflictError(
            operation.itemId,
            operation.expectedRevision,
            serverRevision,
            serverItem,
          )
        }
        if (operation.kind === 'softDeleteItem') {
          transaction.update(itemRef, {
            deletedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            revision: serverRevision + 1,
          })
        } else {
          transaction.update(itemRef, {
            ...operation.changes,
            updatedAt: serverTimestamp(),
            revision: serverRevision + 1,
          })
        }
      })
      await this.outbox.markSucceeded(operation.operationId)
      const remaining = await this.outbox.getPending(
        this.accountId,
        this.householdId,
      )
      this.outboxPending = remaining.length > 0
      this.emitSyncStatus()
    } catch (error: unknown) {
      if (error instanceof ItemRevisionConflictError) {
        const serverItem = error.serverItem ?? operation.baseItem
        await this.outbox.markConflict(
          operation.operationId,
          serverItem,
          this.getErrorCode(error),
        )
        throw error
      }
      const errorCode = this.getErrorCode(error)
      await this.outbox.markAttempt(operation.operationId, errorCode)
      if (errorCode === 'unavailable') {
        this.outboxPending = true
        this.emitSyncStatus()
        return
      }
      throw error
    }
  }

  private async retryPendingItems(): Promise<void> {
    if (this.outboxRetry) {
      return this.outboxRetry
    }
    this.outboxRetry = (async () => {
      const operations = await this.outbox.getPending(
        this.accountId,
        this.householdId,
      )
      this.outboxPending = operations.length > 0
      this.emitSyncStatus()
      for (const operation of operations) {
        try {
          await this.executePendingItemOperation(operation)
        } catch (error: unknown) {
          if (error instanceof ItemRevisionConflictError) {
            continue
          }
          break
        }
      }
      const remaining = await this.outbox.getPending(
        this.accountId,
        this.householdId,
      )
      this.outboxPending = remaining.length > 0
      this.emitSyncStatus()
    })()
    try {
      await this.outboxRetry
    } finally {
      this.outboxRetry = undefined
    }
  }

  async waitForPendingWrites(): Promise<void> {
    while (true) {
      await this.initialize()
      const operations = [...this.pendingOperations]
      if (operations.length > 0) {
        await Promise.all(operations)
        continue
      }

      await waitForFirestoreWrites(this.firestore)
      if (this.pendingOperations.size === 0) {
        return
      }
    }
  }

  private itemsCollection() {
    return collection(
      this.firestore,
      'households',
      this.householdId,
      'products',
    )
  }

  private categoriesCollection() {
    return collection(
      this.firestore,
      'households',
      this.householdId,
      'categories',
    )
  }

  private trackPendingOperation<T>(operation: () => Promise<T>): Promise<T> {
    const pendingOperation = operation()
    this.pendingOperations.add(pendingOperation)
    this.emitSyncStatus()
    void pendingOperation.then(
      () => {
        this.pendingOperations.delete(pendingOperation)
        this.emitSyncStatus(true)
      },
      () => {
        this.pendingOperations.delete(pendingOperation)
        this.emitSyncStatus()
      },
    )
    return pendingOperation
  }

  private async seedDefaultCategories(): Promise<void> {
    const snapshot = await getDocs(this.categoriesCollection())
    if (!snapshot.empty) {
      return
    }

    const batch = writeBatch(this.firestore)
    defaultCategoryNames.forEach((name, index) => {
      batch.set(
        doc(this.categoriesCollection(), defaultCategoryId(name)),
        {
          name,
          order: index,
          updatedAt: serverTimestamp(),
          deletedAt: null,
        },
        { merge: true },
      )
    })
    await batch.commit()
  }

  private subscribeCollection<T>(
    collectionRef: ReturnType<typeof collection>,
    collectionName: 'items' | 'categories',
    mapDocument: (documentId: string, data: DocumentData) => T,
    callback: (values: T[]) => void,
    onError: RepositoryErrorHandler,
  ): Unsubscribe {
    this.collectionSyncMetadata[collectionName] = undefined
    this.emitSyncStatus()
    void this.initialize().catch(onError)
    return onSnapshot(
      collectionRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        this.updateCollectionSyncMetadata(collectionName, snapshot.metadata)
        callback(
          snapshot.docs.map((snapshotDoc) =>
            mapDocument(snapshotDoc.id, snapshotDoc.data()),
          ),
        )
      },
      (error) => {
        this.collectionSyncMetadata[collectionName] = undefined
        this.emitSyncStatus()
        onError(error)
      },
    )
  }

  private updateCollectionSyncMetadata(
    collectionName: 'items' | 'categories',
    metadata: SnapshotMetadata,
  ): void {
    this.collectionSyncMetadata[collectionName] = metadata
    if (
      this.collectionSyncMetadata.items?.fromCache === false &&
      this.collectionSyncMetadata.categories?.fromCache === false
    ) {
      void this.retryPendingItems()
    }
    this.emitSyncStatus(true)
  }

  private getSyncStatus(): RepositorySyncStatus {
    const metadata = Object.values(this.collectionSyncMetadata)
    const hasPendingChanges =
      this.pendingOperations.size > 0 ||
      this.outboxPending ||
      metadata.some((entry) => entry?.hasPendingWrites === true)
    const hasServerSnapshots =
      this.collectionSyncMetadata.items?.fromCache === false &&
      this.collectionSyncMetadata.categories?.fromCache === false

    return {
      mode: 'shared',
      state: hasPendingChanges
        ? 'pending'
        : hasServerSnapshots
          ? 'synchronized'
          : 'synchronizing',
      hasPendingChanges,
      lastConfirmedAt: this.lastConfirmedAt,
    }
  }

  private emitSyncStatus(serverConfirmed = false): void {
    let status = this.getSyncStatus()
    if (serverConfirmed && status.state === 'synchronized') {
      this.lastConfirmedAt = Date.now()
      status = this.getSyncStatus()
    }
    for (const callback of this.syncStatusSubscribers) {
      callback(status)
    }
  }
}
