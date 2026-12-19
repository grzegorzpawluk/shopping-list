import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import type { ListRepository } from '../../data/repository'
import type { Item, Unit } from '../../data/types'
import { findDuplicate, mergeQty } from '../../lib/duplicates'
import { strings, unitOptions } from '../../lib/strings'
import { useActions } from '../useActions'
import { useCategories } from '../categories/hooks/useCategories'
import { DuplicateDialog } from './DuplicateDialog'
import { useItems } from './hooks/useItems'

interface EditItemSheetProps {
  item: Item
  repository?: ListRepository
  onClose: () => void
  onMergeUndo: (items: Item[], message: string) => void
}

interface PendingDuplicate {
  existing: Item
  incoming: Item
}

export function EditItemSheet({
  item,
  repository,
  onClose,
  onMergeUndo,
}: EditItemSheetProps) {
  const categories = useCategories(repository)
  const items = useItems(repository)
  const actions = useActions(repository)
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(String(item.qty))
  const [unit, setUnit] = useState<Unit>(item.unit)
  const [categoryId, setCategoryId] = useState(item.categoryId)
  const [recurring, setRecurring] = useState(item.recurring)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [pendingDuplicate, setPendingDuplicate] =
    useState<PendingDuplicate | null>(null)
  const savingRef = useRef(false)
  const categoriesUnavailable =
    categories.hasError ||
    (!categories.isLoading && (categories.data?.length ?? 0) === 0)
  const itemsUnavailable = items.hasError || (!items.isLoading && !items.data)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current) {
      return
    }

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError(strings.itemNameRequired)
      return
    }

    const parsedQuantity = Number(quantity)
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setError(strings.quantityInvalid)
      return
    }

    if (categoriesUnavailable || categories.isLoading) {
      setError(strings.categoriesUnavailable)
      return
    }

    if (itemsUnavailable || items.isLoading) {
      setError(strings.itemsUnavailable)
      return
    }

    if (!categories.data?.some((category) => category.id === categoryId)) {
      setError(strings.categoriesUnavailable)
      return
    }

    const updatedItem: Item = {
      ...item,
      name: trimmedName,
      qty: parsedQuantity,
      unit,
      categoryId,
      recurring,
      updatedAt: Date.now(),
    }
    const duplicate = findDuplicate(
      items.data ?? [],
      updatedItem.name,
      updatedItem.id,
    )
    if (duplicate) {
      setPendingDuplicate({ existing: duplicate, incoming: updatedItem })
      setError(null)
      return
    }

    await saveItem(updatedItem)
  }

  async function saveItem(updatedItem: Item) {
    if (savingRef.current) {
      return
    }
    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      await actions.upsertItem(updatedItem)
      onClose()
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error ? saveError.message : strings.itemSaveFailed,
      )
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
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

    const timestamp = Date.now()
    const existingBeforeMerge = pendingDuplicate.existing
    const editedBeforeMerge = item
    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      await actions.bulkApply({
        items: [
          {
            ...existingBeforeMerge,
            qty: result.qty,
            checked: false,
            updatedAt: timestamp,
          },
          {
            ...pendingDuplicate.incoming,
            deletedAt: timestamp,
            updatedAt: timestamp,
          },
        ],
      })
      onMergeUndo(
        [existingBeforeMerge, editedBeforeMerge],
        strings.itemMerged(existingBeforeMerge.name),
      )
      onClose()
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

  const mergeResult = pendingDuplicate
    ? mergeQty(pendingDuplicate.existing, pendingDuplicate.incoming)
    : null

  return (
    <Dialog
      closeOnBackdrop
      closeOnEscape
      open
      onClose={onClose}
      placement="top"
      title={strings.editItemTitle(item.name)}
    >
      <form className="space-y-3" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium" htmlFor="edit-item-name">
          {strings.itemName}
          <input
            aria-invalid={error === strings.itemNameRequired}
            aria-required="true"
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            id="edit-item-name"
            onChange={(event) => {
              setName(event.currentTarget.value)
              setError(null)
            }}
            value={name}
          />
        </label>

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <label className="text-sm font-medium" htmlFor="edit-item-quantity">
            {strings.quantity}
            <input
              aria-invalid={error === strings.quantityInvalid}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              id="edit-item-quantity"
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

          <label className="text-sm font-medium" htmlFor="edit-item-unit">
            {strings.unit}
            <select
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              id="edit-item-unit"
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
          className="block text-sm font-medium"
          htmlFor="edit-item-category"
        >
          {strings.category}
          <select
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            disabled={categories.isLoading || categoriesUnavailable}
            id="edit-item-category"
            onChange={(event) => {
              setCategoryId(event.currentTarget.value)
              setError(null)
            }}
            value={categoryId}
          >
            {(categories.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input
            checked={recurring}
            className="size-5 accent-blue-700"
            onChange={(event) => {
              setRecurring(event.currentTarget.checked)
            }}
            type="checkbox"
          />
          {strings.recurring}
        </label>

        {(error || categoriesUnavailable || itemsUnavailable) && (
          <p className="text-sm text-red-700 dark:text-red-300" role="alert">
            {categoriesUnavailable
              ? strings.categoriesUnavailable
              : itemsUnavailable
                ? strings.itemsUnavailable
                : error}
          </p>
        )}

        <Button
          className="w-full"
          disabled={
            isSaving ||
            categories.isLoading ||
            categoriesUnavailable ||
            items.isLoading ||
            itemsUnavailable
          }
          type="submit"
        >
          {isSaving ? strings.savingItem : strings.saveItem}
        </Button>
      </form>
      {pendingDuplicate && mergeResult && (
        <DuplicateDialog
          error={error}
          existing={pendingDuplicate.existing}
          incoming={pendingDuplicate.incoming}
          isSaving={isSaving}
          mergeLabel={strings.mergeProducts}
          mergeResult={mergeResult}
          onCancel={() => setPendingDuplicate(null)}
          onMerge={() => void handleMergeDuplicate()}
          onSeparate={() => void handleSaveSeparately()}
          separateLabel={strings.saveSeparately}
        />
      )}
    </Dialog>
  )
}
