import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Toast } from '../../components/Toast'
import type { ItemChanges, ListRepository } from '../../data/repository'
import type { Item, Unit } from '../../data/types'
import { findDuplicate, mergeQty } from '../../lib/duplicates'
import { strings, unitOptions } from '../../lib/strings'
import { useActions } from '../useActions'
import { useCategories } from '../categories/hooks/useCategories'
import { DuplicateDialog } from './DuplicateDialog'
import { useItems } from './hooks/useItems'

interface ProductFormModalProps {
  mode: 'create' | 'edit'
  open: boolean
  initialProduct?: Item
  repository?: ListRepository
  onClose: () => void
  onMergeUndo?: (items: Item[], message: string) => void
}

interface PendingDuplicate {
  existing: Item
  incoming: Item
}

interface MergeUndo {
  item: Item
  name: string
}

function createNewItem(
  name: string,
  qty: number,
  unit: Unit,
  categoryId: string,
  recurring: boolean,
): Item {
  const timestamp = Date.now()

  return {
    id: crypto.randomUUID(),
    name,
    qty,
    unit,
    categoryId,
    checked: false,
    recurring,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  }
}

function changedItemFields(initial: Item, updated: Item): ItemChanges {
  const changes: ItemChanges = {}
  if (initial.name !== updated.name) changes.name = updated.name
  if (initial.qty !== updated.qty) changes.qty = updated.qty
  if (initial.unit !== updated.unit) changes.unit = updated.unit
  if (initial.categoryId !== updated.categoryId) {
    changes.categoryId = updated.categoryId
  }
  if (initial.checked !== updated.checked) changes.checked = updated.checked
  if (initial.recurring !== updated.recurring) {
    changes.recurring = updated.recurring
  }
  return changes
}

export function ProductFormModal({
  mode,
  open,
  initialProduct,
  repository,
  onClose,
  onMergeUndo,
}: ProductFormModalProps) {
  const categories = useCategories(repository)
  const items = useItems(repository)
  const actions = useActions(repository)
  const [name, setName] = useState(
    mode === 'edit' ? (initialProduct?.name ?? '') : '',
  )
  const [quantity, setQuantity] = useState(
    mode === 'edit' ? String(initialProduct?.qty ?? 1) : '1',
  )
  const [unit, setUnit] = useState<Unit>(
    mode === 'edit' ? (initialProduct?.unit ?? 'szt') : 'szt',
  )
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    mode === 'edit' ? (initialProduct?.categoryId ?? '') : '',
  )
  const [recurring, setRecurring] = useState(
    mode === 'edit' ? (initialProduct?.recurring ?? false) : false,
  )
  const [error, setError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [quantityError, setQuantityError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [pendingDuplicate, setPendingDuplicate] =
    useState<PendingDuplicate | null>(null)
  const [mergeUndo, setMergeUndo] = useState<MergeUndo | null>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const savingRef = useRef(false)
  const mergeUndoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const categoryOptions = [...(categories.data ?? [])].sort(
    (first, second) => first.order - second.order,
  )
  const defaultCategory = categoryOptions.find(
    (category) => category.name === strings.otherCategory,
  )
  const selectedCategory =
    mode === 'edit'
      ? categoryOptions.find((category) => category.id === selectedCategoryId)
      : (categoryOptions.find(
          (category) => category.id === selectedCategoryId,
        ) ?? defaultCategory)
  const categoriesUnavailable =
    categories.hasError ||
    (!categories.isLoading && categoryOptions.length === 0)
  const itemsUnavailable = items.hasError || (!items.isLoading && !items.data)
  const canSubmit =
    !isSaving &&
    !pendingDuplicate &&
    !categories.isLoading &&
    !categoriesUnavailable &&
    !items.isLoading &&
    !itemsUnavailable
  const generalErrorId = 'product-form-error'
  const nameErrorId = 'product-form-name-error'
  const quantityErrorId = 'product-form-quantity-error'
  const title =
    mode === 'edit'
      ? strings.editItemTitle(initialProduct?.name ?? '')
      : strings.addItemTitle

  useEffect(
    () => () => {
      if (mergeUndoTimer.current) {
        clearTimeout(mergeUndoTimer.current)
      }
    },
    [],
  )

  function resetCreateName() {
    setName('')
    setError(null)
    setNameError(null)
    requestAnimationFrame(() => nameInputRef.current?.focus())
  }

  function isValidQuantity(value: string) {
    const parsedQuantity = Number(value)
    return Number.isFinite(parsedQuantity) && parsedQuantity > 0
  }

  function scheduleMergeUndo(item: Item) {
    if (mergeUndoTimer.current) {
      clearTimeout(mergeUndoTimer.current)
    }

    setMergeUndo({
      item: {
        ...item,
        revision: (item.revision ?? 0) + 1,
      },
      name: item.name,
    })
    mergeUndoTimer.current = setTimeout(() => {
      setMergeUndo(null)
      mergeUndoTimer.current = null
    }, 5000)
  }

  async function saveItem(item: Item) {
    if (savingRef.current) {
      return
    }

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      if (mode === 'edit' && initialProduct) {
        const changes = changedItemFields(initialProduct, item)
        if (Object.keys(changes).length > 0) {
          await actions.updateItem(
            initialProduct.id,
            changes,
            initialProduct.revision ?? 0,
            initialProduct,
          )
        }
      } else {
        await actions.upsertItem(item)
      }
      if (mode === 'create') {
        resetCreateName()
      } else {
        onClose()
      }
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error ? saveError.message : strings.itemSaveFailed,
      )
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current) {
      return
    }

    const trimmedName = name.trim()
    const nextNameError = trimmedName ? null : strings.itemNameRequired
    const nextQuantityError = isValidQuantity(quantity)
      ? null
      : strings.quantityInvalid
    setNameError(nextNameError)
    setQuantityError(nextQuantityError)

    if (!trimmedName) {
      nameInputRef.current?.focus()
    }

    if (!trimmedName || nextQuantityError) {
      if (trimmedName) {
        document.getElementById('product-form-quantity')?.focus()
      }
      setError(null)
      return
    }

    const parsedQuantity = Number(quantity)

    if (categoriesUnavailable || categories.isLoading) {
      setError(strings.categoriesUnavailable)
      return
    }

    if (itemsUnavailable || items.isLoading) {
      setError(strings.itemsUnavailable)
      return
    }

    if (!selectedCategory) {
      setError(strings.categoriesUnavailable)
      return
    }

    if (
      mode === 'edit' &&
      !categoryOptions.some((category) => category.id === selectedCategory.id)
    ) {
      setError(strings.categoriesUnavailable)
      return
    }

    const item =
      mode === 'edit' && initialProduct
        ? {
            ...initialProduct,
            name: trimmedName,
            qty: parsedQuantity,
            unit,
            categoryId: selectedCategory.id,
            recurring,
          }
        : createNewItem(
            trimmedName,
            parsedQuantity,
            unit,
            selectedCategory.id,
            recurring,
          )

    const duplicate = findDuplicate(
      items.data ?? [],
      item.name,
      mode === 'edit' ? item.id : undefined,
    )
    if (duplicate) {
      setPendingDuplicate({ existing: duplicate, incoming: item })
      setError(null)
      return
    }

    await saveItem(item)
  }

  async function handleMergeDuplicate() {
    if (!pendingDuplicate || savingRef.current) {
      return
    }

    const result = mergeQty(
      pendingDuplicate.existing,
      pendingDuplicate.incoming,
    )
    if (result.kind !== 'merged') {
      return
    }

    const existingBeforeMerge = pendingDuplicate.existing
    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      if (mode === 'create') {
        await actions.updateItem(
          existingBeforeMerge.id,
          {
            qty: result.qty,
            checked: false,
          },
          existingBeforeMerge.revision ?? 0,
          existingBeforeMerge,
        )
        setPendingDuplicate(null)
        scheduleMergeUndo(existingBeforeMerge)
        resetCreateName()
      } else {
        const editedBeforeMerge = initialProduct
        if (editedBeforeMerge) {
          const changes = changedItemFields(
            editedBeforeMerge,
            pendingDuplicate.incoming,
          )
          if (Object.keys(changes).length > 0) {
            await actions.updateItem(
              editedBeforeMerge.id,
              changes,
              editedBeforeMerge.revision ?? 0,
              editedBeforeMerge,
            )
          }
          await actions.mergeItems(existingBeforeMerge.id, editedBeforeMerge.id)
        }
        if (editedBeforeMerge && onMergeUndo) {
          onMergeUndo(
            [existingBeforeMerge, editedBeforeMerge],
            strings.itemMerged(existingBeforeMerge.name),
          )
        }
        onClose()
      }
    } catch (mergeError: unknown) {
      setError(
        mergeError instanceof Error
          ? mergeError.message
          : strings.itemMergeFailed,
      )
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function handleSaveSeparately() {
    if (!pendingDuplicate) {
      return
    }

    const incoming = pendingDuplicate.incoming
    setPendingDuplicate(null)
    await saveItem(incoming)
  }

  async function handleUndoMerge() {
    if (!mergeUndo) {
      return
    }
    if (mergeUndoTimer.current) {
      clearTimeout(mergeUndoTimer.current)
      mergeUndoTimer.current = null
    }

    setIsSaving(true)
    setError(null)
    try {
      await actions.updateItem(
        mergeUndo.item.id,
        {
          qty: mergeUndo.item.qty,
          checked: mergeUndo.item.checked,
        },
        mergeUndo.item.revision ?? 0,
        mergeUndo.item,
      )
      setMergeUndo(null)
    } catch (undoError: unknown) {
      setError(
        undoError instanceof Error
          ? undoError.message
          : strings.itemRestoreFailed,
      )
      scheduleMergeUndo(mergeUndo.item)
    } finally {
      setIsSaving(false)
    }
  }

  const mergeResult = pendingDuplicate
    ? mergeQty(pendingDuplicate.existing, pendingDuplicate.incoming)
    : null

  return (
    <Dialog
      closeOnBackdrop={mode === 'edit'}
      closeOnEscape={mode === 'edit'}
      fixedFooter
      onClose={onClose}
      open={open}
      placement="top"
      title={title}
    >
      <form
        aria-label={
          mode === 'create' ? strings.addItemForm : strings.editItemTitle('')
        }
        className="flex min-h-0 max-h-[inherit] flex-1 flex-col"
        onSubmit={handleSubmit}
      >
        {mode === 'create' && mergeUndo && (
          <div className="mb-2 shrink-0">
            <Toast
              message={strings.itemMerged(mergeUndo.name)}
              onUndo={() => void handleUndoMerge()}
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
          <label
            className="block text-sm font-medium"
            htmlFor="product-form-name"
          >
            {strings.itemName}
            <input
              aria-describedby={nameError ? nameErrorId : undefined}
              aria-invalid={nameError ? 'true' : undefined}
              aria-required="true"
              className={`mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-slate-800 dark:text-white ${
                nameError
                  ? 'border-red-700 dark:border-red-400'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
              data-autofocus="true"
              id="product-form-name"
              name="productName"
              onChange={(event) => {
                const nextName = event.currentTarget.value
                setName(nextName)
                setNameError(nextName.trim() ? null : nameError)
                setError(null)
              }}
              placeholder={
                mode === 'create' ? strings.addItemPlaceholder : undefined
              }
              ref={nameInputRef}
              type="search"
              enterKeyHint="done"
              autoCapitalize="sentences"
              value={name}
            />
            {nameError && (
              <p
                className="mt-1 text-sm text-red-700 dark:text-red-300"
                id={nameErrorId}
              >
                {nameError}
              </p>
            )}
          </label>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">
            <label
              className="text-sm font-medium"
              htmlFor="product-form-quantity"
            >
              {strings.quantity}
              <input
                aria-describedby={quantityError ? quantityErrorId : undefined}
                aria-invalid={quantityError ? 'true' : undefined}
                className={`mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-slate-800 dark:text-white ${
                  quantityError
                    ? 'border-red-700 dark:border-red-400'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
                id="product-form-quantity"
                inputMode="decimal"
                name="productQuantity"
                onChange={(event) => {
                  const nextQuantity = event.currentTarget.value
                  setQuantity(nextQuantity)
                  setQuantityError(
                    isValidQuantity(nextQuantity) ? null : quantityError,
                  )
                  setError(null)
                }}
                step="any"
                type="search"
                enterKeyHint="done"
                autoCapitalize="sentences"
                value={quantity}
              />
              {quantityError && (
                <p
                  className="mt-1 text-sm text-red-700 dark:text-red-300"
                  id={quantityErrorId}
                >
                  {quantityError}
                </p>
              )}
            </label>

            <label className="text-sm font-medium" htmlFor="product-form-unit">
              {strings.unit}
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                id="product-form-unit"
                name="productUnit"
                onChange={(event) => {
                  const nextUnit = unitOptions.find(
                    (option) => option.value === event.currentTarget.value,
                  )
                  if (nextUnit) {
                    setUnit(nextUnit.value)
                    setError(null)
                  }
                }}
                value={unit}
              >
                {unitOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label
            className="mt-3 block text-sm font-medium"
            htmlFor="product-form-category"
          >
            {strings.category}
            <select
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              disabled={categories.isLoading || categoriesUnavailable}
              id="product-form-category"
              name="productCategory"
              onChange={(event) => {
                setSelectedCategoryId(event.currentTarget.value)
                setError(null)
              }}
              value={selectedCategory?.id ?? ''}
            >
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              checked={recurring}
              className="size-5 accent-blue-700"
              name="productRecurring"
              onChange={(event) => setRecurring(event.currentTarget.checked)}
              type="checkbox"
            />
            {strings.recurring}
          </label>

          {(error || categoriesUnavailable || itemsUnavailable) && (
            <p
              className="mt-3 text-sm text-red-700 dark:text-red-300"
              id={generalErrorId}
              role="alert"
            >
              {categoriesUnavailable
                ? strings.categoriesUnavailable
                : itemsUnavailable
                  ? strings.itemsUnavailable
                  : error}
            </p>
          )}

          {pendingDuplicate && mergeResult && (
            <DuplicateDialog
              description={strings.duplicateSuggestion(
                pendingDuplicate.incoming.name,
              )}
              error={error}
              existing={pendingDuplicate.existing}
              incoming={pendingDuplicate.incoming}
              isSaving={isSaving}
              mergeLabel={
                mode === 'create'
                  ? strings.addToExisting
                  : strings.mergeProducts
              }
              mergeResult={mergeResult}
              onCancel={() => setPendingDuplicate(null)}
              onMerge={() => void handleMergeDuplicate()}
              onSeparate={() => void handleSaveSeparately()}
              separateLabel={
                mode === 'create'
                  ? strings.addSeparately
                  : strings.saveSeparately
              }
            />
          )}
        </div>

        <footer className="mt-3 flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 pt-3 pb-[env(safe-area-inset-bottom)] dark:border-slate-700">
          <Button aria-busy={isSaving} disabled={!canSubmit} type="submit">
            {strings.saveItem}
          </Button>
          <Button onClick={onClose} type="button" variant="secondary">
            {strings.close}
          </Button>
        </footer>
      </form>
    </Dialog>
  )
}
