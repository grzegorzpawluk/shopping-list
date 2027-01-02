export type Unit = 'szt' | 'kg' | 'g' | 'l' | 'ml' | 'opak'

export interface Item {
  id: string
  name: string
  qty: number
  unit: Unit
  categoryId: string
  checked: boolean
  recurring: boolean
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  revision?: number
}

export type PendingItemOperationKind =
  | 'createItem'
  | 'updateItem'
  | 'softDeleteItem'

export type PendingItemOperationStatus = 'pending' | 'conflict'

export interface PendingItemOperation {
  operationId: string
  accountId: string
  householdId: string
  kind: PendingItemOperationKind
  itemId: string
  changes: Partial<
    Pick<
      Item,
      | 'name'
      | 'qty'
      | 'unit'
      | 'categoryId'
      | 'checked'
      | 'recurring'
      | 'deletedAt'
    >
  >
  expectedRevision: number
  baseItem: Item
  intendedItem: Item
  serverItem?: Item
  status: PendingItemOperationStatus
  sequence: number
  createdAt: number
  lastAttemptAt: number | null
  lastErrorCode: string | null
}

export interface Category {
  id: string
  name: string
  order: number
  updatedAt: number
  deletedAt: number | null
}

export interface SharedHouseholdSnapshot {
  scope: string
  accountId: string
  householdId: string
  lastConfirmedAt: number
  stale: boolean
  blocked?: boolean
}

export interface SharedSnapshotItem extends Item {
  scope: string
}

export interface SharedSnapshotCategory extends Category {
  scope: string
}

export interface ExportFile {
  version: 1
  exportedAt: number
  categories: Category[]
  items: Item[]
}
