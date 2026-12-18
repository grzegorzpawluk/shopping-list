import { useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Sheet } from '../../components/Sheet'
import type { ListRepository } from '../../data/repository'
import type { Item, Unit } from '../../data/types'
import { strings, unitOptions } from '../../lib/strings'
import { useActions } from '../useActions'
import { useCategories } from '../categories/hooks/useCategories'

interface EditItemSheetProps {
  item: Item
  repository?: ListRepository
  onClose: () => void
}

export function EditItemSheet({
  item,
  repository,
  onClose,
}: EditItemSheetProps) {
  const categories = useCategories(repository)
  const actions = useActions(repository)
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(String(item.qty))
  const [unit, setUnit] = useState<Unit>(item.unit)
  const [categoryId, setCategoryId] = useState(item.categoryId)
  const [recurring, setRecurring] = useState(item.recurring)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const categoriesUnavailable =
    categories.hasError ||
    (!categories.isLoading && (categories.data?.length ?? 0) === 0)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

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

    if (!categories.data?.some((category) => category.id === categoryId)) {
      setError(strings.categoriesUnavailable)
      return
    }

    setIsSaving(true)
    setError(null)
    try {
      await actions.upsertItem({
        ...item,
        name: trimmedName,
        qty: parsedQuantity,
        unit,
        categoryId,
        recurring,
        updatedAt: Date.now(),
      })
      onClose()
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error ? saveError.message : strings.itemSaveFailed,
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={strings.editItemTitle(item.name)}>
      <form className="space-y-4" onSubmit={handleSubmit}>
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

        <div className="grid grid-cols-2 gap-3">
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

        {(error || categoriesUnavailable) && (
          <p className="text-sm text-red-700 dark:text-red-300" role="alert">
            {categoriesUnavailable ? strings.categoriesUnavailable : error}
          </p>
        )}

        <Button
          className="w-full"
          disabled={isSaving || categories.isLoading || categoriesUnavailable}
          type="submit"
        >
          {isSaving ? strings.savingItem : strings.saveItem}
        </Button>
      </form>
    </Sheet>
  )
}
