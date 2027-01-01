import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  waitForPendingWrites as waitForFirestoreWrites,
  type Firestore,
  type Unsubscribe,
  type DocumentData,
} from 'firebase/firestore'
import type { ListRepository, RepositoryErrorHandler } from './repository'
import type { Category, Item } from './types'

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
  private readonly firestore: Firestore
  private readonly householdId: string

  constructor(
    firestore: Firestore,
    householdId: string,
  ) {
    this.firestore = firestore
    this.householdId = householdId
  }

  initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.seedDefaultCategories().catch(
        (error: unknown) => {
          this.initialization = undefined
          throw error
        },
      )
    }
    return this.initialization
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
      (documentId, data) => categoryFromFirestore(documentId, data),
      callback,
      onError,
    )
  }

  upsertItem(item: Item): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      await setDoc(
        doc(this.itemsCollection(), item.id),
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
        },
        { merge: true },
      )
    })
  }

  softDeleteItem(id: string): Promise<void> {
    return this.trackPendingOperation(async () => {
      await this.initialize()
      await updateDoc(doc(this.itemsCollection(), id), {
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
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
        const batch = writeBatch(this.firestore)
        const chunk = changes.items!.slice(index, index + 450)
        for (const item of chunk) {
          batch.set(
            doc(this.itemsCollection(), item.id),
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
            },
            { merge: true },
          )
        }
        await batch.commit()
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
              deletedAt:
                category.deletedAt === null ? null : serverTimestamp(),
            },
            { merge: true },
          )
        }
        await batch.commit()
      }
    })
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
    void pendingOperation.then(
      () => this.pendingOperations.delete(pendingOperation),
      () => this.pendingOperations.delete(pendingOperation),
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
    mapDocument: (documentId: string, data: DocumentData) => T,
    callback: (values: T[]) => void,
    onError: RepositoryErrorHandler,
  ): Unsubscribe {
    void this.initialize().catch(onError)
    return onSnapshot(
      collectionRef,
      (snapshot) =>
        callback(
          snapshot.docs.map((snapshotDoc) =>
            mapDocument(snapshotDoc.id, snapshotDoc.data()),
          ),
        ),
      onError,
    )
  }
}
