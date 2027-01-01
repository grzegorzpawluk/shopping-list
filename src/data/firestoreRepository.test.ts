import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FirestoreRepository } from './firestoreRepository'
import type { Item } from './types'

const firestoreMocks = vi.hoisted(() => ({
  setDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  transactionGet: vi.fn(),
  transactionUpdate: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
  unsubscribe: vi.fn(),
  batchSet: vi.fn(),
  batchUpdate: vi.fn(),
  batchCommit: vi.fn(async (): Promise<void> => undefined),
  waitForPendingWrites: vi.fn(async (): Promise<void> => undefined),
}))

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((...segments: unknown[]) => ({
    path: segments.slice(1).join('/'),
  })),
  doc: vi.fn((collectionRef: { path: string }, id: string) => ({
    path: `${collectionRef.path}/${id}`,
  })),
  getDocs: firestoreMocks.getDocs,
  onSnapshot: vi.fn(
    (
      _collection: unknown,
      next: (snapshot: { docs: Array<{ id: string; data: () => unknown }> }) => void,
      onError: (error: unknown) => void,
    ) => {
      firestoreMocks.onSnapshot(next, onError)
      next({ docs: [] })
      return firestoreMocks.unsubscribe
    },
  ),
  serverTimestamp: vi.fn(() => ({ __serverTimestamp: true })),
  Timestamp: {
    fromMillis: vi.fn((milliseconds: number) => ({
      toMillis: () => milliseconds,
    })),
  },
  setDoc: firestoreMocks.setDoc,
  updateDoc: firestoreMocks.updateDoc,
  runTransaction: vi.fn(
    async (
      _firestore: unknown,
      update: (transaction: {
        get: typeof firestoreMocks.transactionGet
        update: typeof firestoreMocks.transactionUpdate
      }) => Promise<void>,
    ) =>
      update({
        get: firestoreMocks.transactionGet,
        update: firestoreMocks.transactionUpdate,
      }),
  ),
  writeBatch: vi.fn(() => ({
    set: firestoreMocks.batchSet,
    update: firestoreMocks.batchUpdate,
    commit: firestoreMocks.batchCommit,
  })),
  waitForPendingWrites: firestoreMocks.waitForPendingWrites,
}))

const item: Item = {
  id: 'item-1',
  name: 'Mleko',
  qty: 2,
  unit: 'l',
  categoryId: 'default-nabial',
  checked: false,
  recurring: true,
  createdAt: 100,
  updatedAt: 200,
  deletedAt: null,
}

describe('FirestoreRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    firestoreMocks.transactionGet.mockReset()
    firestoreMocks.transactionUpdate.mockReset()
    firestoreMocks.getDocs.mockResolvedValue({
      empty: false,
      docs: [],
    })
  })

  it('updates only supplied fields and adds a server timestamp', async () => {
    const repository = new FirestoreRepository({} as never, 'household-1')

    await repository.updateItem(item.id, { checked: true })

    expect(firestoreMocks.batchUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'households/household-1/products/item-1' }),
      {
        checked: true,
        updatedAt: { __serverTimestamp: true },
      },
    )
  })

  it('applies batched partial item updates without replacing other fields', async () => {
    const repository = new FirestoreRepository({} as never, 'household-1')

    await repository.updateItems([
      { id: 'item-1', changes: { checked: true } },
      { id: 'item-2', changes: { qty: 3 } },
    ])

    expect(firestoreMocks.batchUpdate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ path: 'households/household-1/products/item-1' }),
      { checked: true, updatedAt: { __serverTimestamp: true } },
    )
    expect(firestoreMocks.batchUpdate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ path: 'households/household-1/products/item-2' }),
      { qty: 3, updatedAt: { __serverTimestamp: true } },
    )
    expect(firestoreMocks.batchCommit).toHaveBeenCalledOnce()
  })

  it('splits partial updates into safe Firestore batches', async () => {
    const repository = new FirestoreRepository({} as never, 'household-1')

    await repository.updateItems(
      Array.from({ length: 451 }, (_, index) => ({
        id: `item-${index}`,
        changes: { checked: true },
      })),
    )

    expect(firestoreMocks.batchUpdate).toHaveBeenCalledTimes(451)
    expect(firestoreMocks.batchCommit).toHaveBeenCalledTimes(2)
  })

  it('atomically merges active duplicates without replacing unrelated fields', async () => {
    const keep = { ...item, name: ' Mléko ', qty: 1, checked: true }
    const remove = {
      ...item,
      id: 'item-2',
      name: 'Mleko',
      qty: 500,
      unit: 'ml' as const,
      categoryId: 'other-category',
    }
    firestoreMocks.transactionGet.mockImplementation(
      async (reference: { path: string }) => {
        const document = reference.path.endsWith('item-1') ? keep : remove
        return {
          id: document.id,
          exists: () => true,
          data: () => ({
            ...document,
            createdAt: { toMillis: () => document.createdAt },
            updatedAt: { toMillis: () => document.updatedAt },
          }),
        }
      },
    )
    const repository = new FirestoreRepository({} as never, 'household-1')

    await repository.mergeItems(keep.id, remove.id)

    expect(firestoreMocks.transactionUpdate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ path: 'households/household-1/products/item-1' }),
      {
        qty: 1.5,
        checked: false,
        updatedAt: { __serverTimestamp: true },
      },
    )
    expect(firestoreMocks.transactionUpdate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ path: 'households/household-1/products/item-2' }),
      expect.objectContaining({
        deletedAt: { __serverTimestamp: true },
        updatedAt: { __serverTimestamp: true },
      }),
    )
  })

  it('maps collection documents to the domain model', async () => {
    firestoreMocks.getDocs.mockResolvedValue({
      empty: false,
      docs: [
        {
          id: item.id,
          data: () => ({
            ...item,
            createdAt: { toMillis: () => 100 },
            updatedAt: { toMillis: () => 200 },
            deletedAt: null,
          }),
        },
      ],
    })
    const repository = new FirestoreRepository({} as never, 'household-1')

    await expect(repository.getItems()).resolves.toEqual([item])
  })

  it('writes changed items as a merge and soft-deletes separately', async () => {
    const repository = new FirestoreRepository({} as never, 'household-1')

    await repository.upsertItem({ ...item, checked: true })
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'households/household-1/products/item-1' }),
      expect.objectContaining({ checked: true }),
      { merge: true },
    )

    await repository.softDeleteItem(item.id)
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'households/household-1/products/item-1' }),
      expect.objectContaining({
        deletedAt: expect.any(Object),
        updatedAt: expect.any(Object),
      }),
    )
  })

  it('subscribes to snapshots and supports cleanup', async () => {
    const repository = new FirestoreRepository({} as never, 'household-1')
    const callback = vi.fn()
    const onError = vi.fn()

    const unsubscribe = repository.subscribeItems(callback, onError)
    unsubscribe()

    expect(callback).toHaveBeenCalledWith([])
    expect(firestoreMocks.unsubscribe).toHaveBeenCalledOnce()
  })

  it('seeds default categories only for an empty household', async () => {
    firestoreMocks.getDocs.mockResolvedValue({
      empty: true,
      docs: [],
    })
    const repository = new FirestoreRepository({} as never, 'household-1')

    await repository.initialize()

    expect(firestoreMocks.batchSet).toHaveBeenCalledTimes(9)
    expect(firestoreMocks.batchCommit).toHaveBeenCalledOnce()
  })

  it('waits for all repository batches before checking Firestore writes', async () => {
    let resolveFirstBatch!: () => void
    firestoreMocks.batchCommit.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveFirstBatch = resolve
        }),
    )
    const repository = new FirestoreRepository({} as never, 'household-1')
    const bulkOperation = repository.bulkApply({
      items: Array.from({ length: 451 }, (_, index) => ({
        ...item,
        id: `item-${index}`,
      })),
    })
    await vi.waitFor(() =>
      expect(firestoreMocks.batchCommit).toHaveBeenCalledOnce(),
    )

    let writesSettled = false
    const writeBarrier = repository.waitForPendingWrites().then(() => {
      writesSettled = true
    })
    await Promise.resolve()
    expect(writesSettled).toBe(false)
    expect(firestoreMocks.waitForPendingWrites).not.toHaveBeenCalled()

    resolveFirstBatch()
    await Promise.all([bulkOperation, writeBarrier])

    expect(firestoreMocks.batchCommit).toHaveBeenCalledTimes(2)
    expect(firestoreMocks.waitForPendingWrites).toHaveBeenCalledOnce()
  })
})
