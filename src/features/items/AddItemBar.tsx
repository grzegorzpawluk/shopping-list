import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Toast } from '../../components/Toast'
import type { ListRepository } from '../../data/repository'
import type { Item, Unit } from '../../data/types'
import { strings, unitOptions } from '../../lib/strings'
import { findDuplicate, mergeQty } from '../../lib/duplicates'
import { useActions } from '../useActions'
import { useCategories } from '../categories/hooks/useCategories'
import { DuplicateDialog } from './DuplicateDialog'
import { useItems } from './hooks/useItems'

interface AddItemBarProps {
  repository?: ListRepository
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

function updateMergedItem(existing: Item, qty: number): Item {
  return {
    ...existing,
    qty,
    checked: false,
    updatedAt: Date.now(),
  }
}

function updateTimestamp(item: Item): Item {
  return { ...item, updatedAt: Date.now() }
}

export function AddItemBar({ repository }: AddItemBarProps) {
  const categories = useCategories(repository)
  const items = useItems(repository)
  const actions = useActions(repository)
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState<Unit>('szt')
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [recurring, setRecurring] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
    categoryOptions.find((category) => category.id === selectedCategoryId) ??
    defaultCategory
  const categoriesUnavailable =
    categories.hasError ||
    (!categories.isLoading && selectedCategory === undefined)
  const itemsUnavailable = items.hasError || (!items.isLoading && !items.data)
  const canSubmit =
    !isSaving &&
    !pendingDuplicate &&
    !categories.isLoading &&
    !categoriesUnavailable &&
    !items.isLoading &&
    !itemsUnavailable
  const errorId = 'add-item-error'

  useEffect(
    () => () => {
      if (mergeUndoTimer.current) {
        clearTimeout(mergeUndoTimer.current)
      }
    },
    [],
  )

  function resetForm() {
    setName('')
    setError(null)
    nameInputRef.current?.focus()
  }

  function scheduleMergeUndo(item: Item) {
    if (mergeUndoTimer.current) {
      clearTimeout(mergeUndoTimer.current)
    }

    setMergeUndo({ item, name: item.name })
    mergeUndoTimer.current = setTimeout(() => {
      setMergeUndo(null)
      mergeUndoTimer.current = null
    }, 5000)
  }

  async function saveNewItem(item: Item) {
    if (savingRef.current) {
      return
    }

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      await actions.upsertItem(item)
      resetForm()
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
    if (!trimmedName) {
      setError(strings.itemNameRequired)
      nameInputRef.current?.focus()
      return
    }

    const parsedQuantity = Number(quantity)
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setError(strings.quantityInvalid)
      return
    }

    if (!selectedCategory) {
      setError(strings.categoriesUnavailable)
      return
    }

    const item = createNewItem(
      trimmedName,
      parsedQuantity,
      unit,
      selectedCategory.id,
      recurring,
    )

    const duplicate = findDuplicate(items.data ?? [], item.name)
    if (duplicate) {
      setPendingDuplicate({ existing: duplicate, incoming: item })
      setError(null)
      return
    }

    await saveNewItem(item)
  }

  async function handleMergeDuplicate() {
    if (!pendingDuplicate) {
      return
    }
    if (savingRef.current) {
      return
    }

    const result = mergeQty(
      pendingDuplicate.existing,
      pendingDuplicate.incoming,
    )
    if (result.kind !== 'merged') {
      return
    }

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      await actions.bulkApply({
        items: [updateMergedItem(pendingDuplicate.existing, result.qty)],
      })
      setPendingDuplicate(null)
      scheduleMergeUndo(pendingDuplicate.existing)
      resetForm()
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : strings.itemMergeFailed,
      )
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function handleAddSeparately() {
    if (!pendingDuplicate) {
      return
    }

    const incoming = pendingDuplicate.incoming
    setPendingDuplicate(null)
    await saveNewItem(incoming)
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
      await actions.bulkApply({ items: [updateTimestamp(mergeUndo.item)] })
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
    <>
      <button
        aria-label={strings.addItemTitle}
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center rounded-full bg-blue-700 text-3xl leading-none text-white shadow-lg transition-colors hover:bg-blue-800 active:bg-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
        onClick={() => setOpen(true)}
        type="button"
      >
        +
      </button>
      <Dialog
        closeOnBackdrop={false}
        closeOnEscape={false}
        onClose={() => setOpen(false)}
        open={open}
        placement="top"
        title={strings.addItemTitle}
      >
        <form aria-label={strings.addItemForm} onSubmit={handleSubmit}>
          {mergeUndo && (
            <div className="mb-2">
              <Toast
                message={strings.itemMerged(mergeUndo.name)}
                onUndo={() => void handleUndoMerge()}
              />
            </div>
          )}
          <label className="sr-only" htmlFor="add-item-name">
            {strings.itemName}
          </label>
          <div className="flex min-w-0 gap-2">
            <input
              aria-describedby={
                error || categories.hasError || items.hasError
                  ? errorId
                  : undefined
              }
              aria-invalid={error === strings.itemNameRequired}
              aria-required="true"
              autoComplete="off"
              data-autofocus="true"
              className="min-h-[var(--ui-control-size)] min-w-0 flex-1 rounded-[var(--ui-control-radius)] border border-slate-300 bg-white px-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              id="add-item-name"
              onChange={(event) => {
                setName(event.currentTarget.value)
                setError(null)
              }}
              placeholder={strings.addItemPlaceholder}
              ref={nameInputRef}
              value={name}
            />
            <Button className="shrink-0" disabled={!canSubmit} type="submit">
              {isSaving ? strings.addingItem : strings.addItem}
            </Button>
          </div>

          <Button
            aria-controls="add-item-details"
            aria-expanded={detailsOpen}
            className="mt-1 min-h-11 px-2 py-1 text-sm"
            onClick={() => setDetailsOpen((isOpen) => !isOpen)}
            type="button"
            variant="secondary"
          >
            {strings.addItemOptions}
          </Button>

          <div
            className="mt-2 grid max-h-[45vh] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:max-h-none sm:grid-cols-3"
            hidden={!detailsOpen}
            id="add-item-details"
          >
            <label className="text-sm font-medium" htmlFor="add-item-quantity">
              {strings.quantity}
              <input
                aria-describedby={
                  error === strings.quantityInvalid ? errorId : undefined
                }
                aria-invalid={error === strings.quantityInvalid}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                id="add-item-quantity"
                inputMode="decimal"
                onChange={(event) => {
                  setQuantity(event.currentTarget.value)
                  setError(null)
                }}
                step="any"
                type="number"
                value={quantity}
              />
            </label>

            <label className="text-sm font-medium" htmlFor="add-item-unit">
              {strings.unit}
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                id="add-item-unit"
                onChange={(event) => {
                  const selectedUnit = unitOptions.find(
                    (option) => option.value === event.currentTarget.value,
                  )
                  if (selectedUnit) {
                    setUnit(selectedUnit.value)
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

            <label
              className="col-span-2 text-sm font-medium sm:col-span-1"
              htmlFor="add-item-category"
            >
              {strings.category}
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                disabled={categories.isLoading || categories.hasError}
                id="add-item-category"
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

            <label className="col-span-2 flex min-h-11 items-center gap-3 text-sm font-medium sm:col-span-3">
              <input
                checked={recurring}
                className="size-5 accent-blue-700"
                onChange={(event) => setRecurring(event.currentTarget.checked)}
                type="checkbox"
              />
              {strings.recurring}
            </label>
          </div>

          {(error || categoriesUnavailable || itemsUnavailable) && (
            <p
              className="mt-2 text-sm text-red-700 dark:text-red-300"
              id={errorId}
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
              error={error}
              existing={pendingDuplicate.existing}
              incoming={pendingDuplicate.incoming}
              isSaving={isSaving}
              mergeLabel={strings.addToExisting}
              mergeResult={mergeResult}
              onCancel={() => setPendingDuplicate(null)}
              onMerge={() => void handleMergeDuplicate()}
              onSeparate={() => void handleAddSeparately()}
              separateLabel={strings.addSeparately}
            />
          )}
        </form>
      </Dialog>
    </>
  )
}
