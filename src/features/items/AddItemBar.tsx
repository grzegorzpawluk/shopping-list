import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import type { ListRepository } from '../../data/repository'
import type { Item, Unit } from '../../data/types'
import { strings, unitOptions } from '../../lib/strings'
import { useActions } from '../useActions'
import { useCategories } from '../categories/hooks/useCategories'

interface AddItemBarProps {
  repository?: ListRepository
}

function createNewItem(
  name: string,
  qty: number,
  unit: Unit,
  categoryId: string,
): Item {
  const timestamp = Date.now()

  return {
    id: crypto.randomUUID(),
    name,
    qty,
    unit,
    categoryId,
    checked: false,
    recurring: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  }
}

export function AddItemBar({ repository }: AddItemBarProps) {
  const categories = useCategories(repository)
  const actions = useActions(repository)
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState<Unit>('szt')
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const nameInputRef = useRef<HTMLInputElement>(null)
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
  const canSubmit = !isSaving && !categories.isLoading && !categoriesUnavailable
  const errorId = 'add-item-error'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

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
    )

    setIsSaving(true)
    setError(null)
    try {
      await actions.upsertItem(item)
      setName('')
      setQuantity('1')
      setUnit('szt')
      setSelectedCategoryId('')
      nameInputRef.current?.focus()
    } catch (saveError: unknown) {
      setError(
        saveError instanceof Error ? saveError.message : strings.itemSaveFailed,
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      aria-label={strings.addItemForm}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900"
      onSubmit={handleSubmit}
    >
      <div className="mx-auto max-w-xl">
        <label className="sr-only" htmlFor="add-item-name">
          {strings.itemName}
        </label>
        <div className="flex gap-2">
          <input
            aria-describedby={
              error || categories.hasError ? errorId : undefined
            }
            aria-invalid={error === strings.itemNameRequired}
            aria-required="true"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            id="add-item-name"
            onChange={(event) => {
              setName(event.currentTarget.value)
              setError(null)
            }}
            placeholder={strings.addItemPlaceholder}
            ref={nameInputRef}
            value={name}
          />
          <Button disabled={!canSubmit} type="submit">
            {isSaving ? strings.addingItem : strings.addItem}
          </Button>
        </div>

        <Button
          aria-controls="add-item-details"
          aria-expanded={detailsOpen}
          className="mt-2 px-2 text-sm"
          onClick={() => setDetailsOpen((isOpen) => !isOpen)}
          type="button"
          variant="secondary"
        >
          {strings.addItemOptions}
        </Button>

        <div
          className="mt-2 grid grid-cols-3 gap-2"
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

          <label className="text-sm font-medium" htmlFor="add-item-category">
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
        </div>

        {(error || categoriesUnavailable) && (
          <p
            className="mt-2 text-sm text-red-700 dark:text-red-300"
            id={errorId}
            role="alert"
          >
            {categoriesUnavailable ? strings.categoriesUnavailable : error}
          </p>
        )}
      </div>
    </form>
  )
}
