import type { Category, ExportFile, Item, Unit } from '../data/types'
import { normalizeName } from './normalize'
import { mergeQty } from './duplicates'

const units = new Set<Unit>(['szt', 'kg', 'g', 'l', 'ml', 'opak'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isDeletedAt(value: unknown): value is number | null {
  return value === null || isTimestamp(value)
}

function isCategory(value: unknown): value is Category {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.order === 'number' &&
    Number.isFinite(value.order) &&
    isTimestamp(value.updatedAt) &&
    isDeletedAt(value.deletedAt)
  )
}

function isItem(value: unknown): value is Item {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.qty === 'number' &&
    Number.isFinite(value.qty) &&
    value.qty > 0 &&
    typeof value.unit === 'string' &&
    units.has(value.unit as Unit) &&
    typeof value.categoryId === 'string' &&
    value.categoryId.length > 0 &&
    typeof value.checked === 'boolean' &&
    typeof value.recurring === 'boolean' &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt) &&
    isDeletedAt(value.deletedAt)
  )
}

export function parseExportFile(value: unknown): ExportFile {
  if (!isRecord(value)) {
    throw new Error('Niepoprawny format pliku JSON.')
  }

  if (value.version !== 1 || !isTimestamp(value.exportedAt)) {
    throw new Error('Niepoprawna wersja lub metadane pliku.')
  }

  if (
    !Array.isArray(value.categories) ||
    !Array.isArray(value.items) ||
    !value.categories.every(isCategory) ||
    !value.items.every(isItem)
  ) {
    throw new Error('Plik zawiera niepoprawne kategorie lub produkty.')
  }

  const categories = value.categories
  const items = value.items
  const categoryIds = new Set(categories.map((category) => category.id))

  if (
    items.some(
      (item) => item.categoryId.length > 0 && !categoryIds.has(item.categoryId),
    )
  ) {
    throw new Error('Produkt wskazuje nieistniejącą kategorię.')
  }

  return {
    version: 1,
    exportedAt: value.exportedAt,
    categories,
    items,
  }
}

export function createExportFile(
  categories: readonly Category[],
  items: readonly Item[],
): ExportFile {
  return {
    version: 1,
    exportedAt: Date.now(),
    categories: [...categories],
    items: [...items],
  }
}

export type ImportMode = 'replace' | 'merge'

export interface ImportChanges {
  categories: Category[]
  items: Item[]
}

export function buildImportChanges(
  existingCategories: readonly Category[],
  existingItems: readonly Item[],
  imported: ExportFile,
  mode: ImportMode,
  timestamp = Date.now(),
): ImportChanges {
  if (mode === 'replace') {
    return {
      categories: [
        ...existingCategories
          .filter((category) => category.deletedAt === null)
          .map((category) => ({
            ...category,
            deletedAt: timestamp,
            updatedAt: timestamp,
          })),
        ...imported.categories,
      ],
      items: [
        ...existingItems
          .filter((item) => item.deletedAt === null)
          .map((item) => ({
            ...item,
            deletedAt: timestamp,
            updatedAt: timestamp,
          })),
        ...imported.items,
      ],
    }
  }

  const categoryMap = new Map<string, string>()
  const categories = existingCategories.map((category) => ({ ...category }))

  for (const importedCategory of imported.categories) {
    const existingById = categories.find(
      (category) =>
        category.deletedAt === null && category.id === importedCategory.id,
    )
    const existingByName = categories.find(
      (category) =>
        category.deletedAt === null &&
        normalizeName(category.name) === normalizeName(importedCategory.name),
    )
    const existingCategory = existingById ?? existingByName

    if (existingCategory) {
      categoryMap.set(importedCategory.id, existingCategory.id)
    } else {
      categories.push({ ...importedCategory, deletedAt: null })
      categoryMap.set(importedCategory.id, importedCategory.id)
    }
  }

  const items = existingItems.map((item) => ({ ...item }))

  for (const importedItem of imported.items) {
    if (importedItem.deletedAt !== null) {
      items.push({
        ...importedItem,
        categoryId:
          categoryMap.get(importedItem.categoryId) ?? importedItem.categoryId,
      })
      continue
    }

    const duplicate = items.find(
      (item) =>
        item.deletedAt === null &&
        normalizeName(item.name) === normalizeName(importedItem.name),
    )

    if (!duplicate) {
      items.push({
        ...importedItem,
        categoryId:
          categoryMap.get(importedItem.categoryId) ?? importedItem.categoryId,
        deletedAt: null,
      })
      continue
    }

    const merge = mergeQty(duplicate, importedItem)
    if (merge.kind === 'incompatible') {
      items.push({
        ...importedItem,
        categoryId:
          categoryMap.get(importedItem.categoryId) ?? importedItem.categoryId,
        deletedAt: null,
      })
      continue
    }

    const index = items.findIndex((item) => item.id === duplicate.id)
    items[index] = {
      ...duplicate,
      qty: merge.qty,
      unit: merge.unit,
      checked: false,
      updatedAt: timestamp,
    }
  }

  return { categories, items }
}
