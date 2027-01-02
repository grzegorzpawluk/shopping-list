import { useState } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import type { PendingItemConflict } from '../../data/pendingItemOutbox'
import type { Category, Item, Unit } from '../../data/types'
import { strings, unitOptions } from '../../lib/strings'

interface ItemConflictDialogProps {
  open: boolean
  conflicts: PendingItemConflict[]
  categories: Category[]
  onKeepServer: (conflict: PendingItemConflict) => Promise<void>
  onApplyMine: (conflict: PendingItemConflict) => Promise<void>
  onApplyManual: (
    conflict: PendingItemConflict,
    manualItem: Item,
  ) => Promise<void>
  onClose: () => void
}

type FieldName =
  'name' | 'qty' | 'unit' | 'categoryId' | 'checked' | 'recurring'

const fieldNames: Array<{ field: FieldName; label: string }> = [
  { field: 'name', label: strings.itemName },
  { field: 'qty', label: strings.quantity },
  { field: 'unit', label: strings.unit },
  { field: 'categoryId', label: strings.category },
  { field: 'checked', label: strings.checked },
  { field: 'recurring', label: strings.recurringShort },
]

function fieldValue(item: Item, field: FieldName): string | number | boolean {
  return item[field]
}

function displayField(
  item: Item,
  field: FieldName,
  categories: Category[],
): string {
  const value = fieldValue(item, field)
  if (field === 'categoryId') {
    return (
      categories.find((category) => category.id === value)?.name ??
      strings.unknownCategory
    )
  }
  if (typeof value === 'boolean') {
    return value ? strings.yes : strings.no
  }
  return String(value)
}

export function ItemConflictDialog({
  open,
  conflicts,
  categories,
  onKeepServer,
  onApplyMine,
  onApplyManual,
  onClose,
}: ItemConflictDialogProps) {
  const [index, setIndex] = useState(0)
  const activeIndex = Math.min(index, Math.max(0, conflicts.length - 1))
  const conflict = conflicts[activeIndex]

  if (!open || !conflict) {
    return null
  }

  return (
    <ItemConflictDialogContent
      key={conflict.operationId}
      categories={categories}
      conflict={conflict}
      conflictCount={conflicts.length}
      index={activeIndex}
      onApplyManual={onApplyManual}
      onApplyMine={onApplyMine}
      onClose={onClose}
      onKeepServer={onKeepServer}
      onNavigate={setIndex}
      open={open}
    />
  )
}

interface ItemConflictDialogContentProps {
  open: boolean
  conflict: PendingItemConflict
  conflictCount: number
  index: number
  categories: Category[]
  onKeepServer: (conflict: PendingItemConflict) => Promise<void>
  onApplyMine: (conflict: PendingItemConflict) => Promise<void>
  onApplyManual: (
    conflict: PendingItemConflict,
    manualItem: Item,
  ) => Promise<void>
  onClose: () => void
  onNavigate: (index: number) => void
}

function ItemConflictDialogContent({
  open,
  conflict,
  conflictCount,
  index,
  categories,
  onKeepServer,
  onApplyMine,
  onApplyManual,
  onClose,
  onNavigate,
}: ItemConflictDialogContentProps) {
  const [manualItem, setManualItem] = useState<Item>({
    ...conflict.intendedItem,
  })
  const [manualOpen, setManualOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function runDecision(decision: () => Promise<void>): Promise<void> {
    if (saving) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      await decision()
    } catch {
      setError(strings.conflictSaveFailed)
    } finally {
      setSaving(false)
    }
  }

  const differences = fieldNames.filter(
    ({ field }) =>
      fieldValue(conflict.serverItem, field) !==
      fieldValue(conflict.intendedItem, field),
  )

  return (
    <Dialog
      fixedFooter
      onClose={onClose}
      open={open}
      placement="top"
      title={`${strings.conflictTitle}: ${conflict.intendedItem.name}`}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
          <span>{strings.conflictCount(conflictCount)}</span>
          {conflictCount > 1 && (
            <div className="flex gap-1.5">
              <Button
                aria-label={strings.conflictPrevious}
                disabled={index === 0}
                onClick={() => onNavigate(index - 1)}
                variant="secondary"
              >
                ←
              </Button>
              <Button
                aria-label={strings.conflictNext}
                disabled={index === conflictCount - 1}
                onClick={() => onNavigate(index + 1)}
                variant="secondary"
              >
                →
              </Button>
            </div>
          )}
        </div>

        <p className="mb-3 text-sm">{strings.conflictDescription}</p>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
          {differences.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">
                {strings.conflictDifferences}
              </h3>
              {differences.map(({ field, label }) => (
                <div
                  className="grid grid-cols-[1fr_1fr] gap-2 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700"
                  key={field}
                >
                  <div>
                    <div className="text-xs text-slate-500">
                      {strings.conflictServerVersion}
                    </div>
                    <div>
                      {displayField(conflict.serverItem, field, categories)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">
                      {strings.conflictPendingVersion}
                    </div>
                    <div>
                      {displayField(conflict.intendedItem, field, categories)}
                    </div>
                  </div>
                  <div className="col-span-2 font-medium">{label}</div>
                </div>
              ))}
            </div>
          )}

          {manualOpen && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                if (!manualItem.name.trim()) {
                  setError(strings.itemNameRequired)
                  return
                }
                if (!Number.isFinite(manualItem.qty) || manualItem.qty <= 0) {
                  setError(strings.quantityInvalid)
                  return
                }
                void runDecision(() =>
                  onApplyManual(conflict, {
                    ...manualItem,
                    name: manualItem.name.trim(),
                  }),
                )
              }}
            >
              <h3 className="text-sm font-semibold">
                {strings.conflictManualTitle}
              </h3>
              <label className="block text-sm font-medium">
                {strings.itemName}
                <input
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
                  onChange={(event) =>
                    setManualItem({ ...manualItem, name: event.target.value })
                  }
                  value={manualItem.name}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-sm font-medium">
                  {strings.quantity}
                  <input
                    className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
                    min="0"
                    onChange={(event) =>
                      setManualItem({
                        ...manualItem,
                        qty: Number(event.target.value),
                      })
                    }
                    type="number"
                    value={manualItem.qty}
                  />
                </label>
                <label className="block text-sm font-medium">
                  {strings.unit}
                  <select
                    className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
                    onChange={(event) =>
                      setManualItem({
                        ...manualItem,
                        unit: event.target.value as Unit,
                      })
                    }
                    value={manualItem.unit}
                  >
                    {unitOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium">
                {strings.category}
                <select
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
                  onChange={(event) =>
                    setManualItem({
                      ...manualItem,
                      categoryId: event.target.value,
                    })
                  }
                  value={manualItem.categoryId}
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  checked={manualItem.checked}
                  onChange={(event) =>
                    setManualItem({
                      ...manualItem,
                      checked: event.target.checked,
                    })
                  }
                  type="checkbox"
                />
                {strings.checked}
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  checked={manualItem.recurring}
                  onChange={(event) =>
                    setManualItem({
                      ...manualItem,
                      recurring: event.target.checked,
                    })
                  }
                  type="checkbox"
                />
                {strings.recurring}
              </label>
              <Button disabled={saving} type="submit">
                {strings.conflictApplyManual}
              </Button>
            </form>
          )}
        </div>

        {error && (
          <p
            className="mt-2 text-sm text-red-700 dark:text-red-300"
            role="alert"
          >
            {error}
          </p>
        )}

        {!manualOpen && (
          <div className="mt-3 flex shrink-0 flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-700 sm:flex-row">
            <Button
              disabled={saving}
              onClick={() => void runDecision(() => onKeepServer(conflict))}
              variant="secondary"
            >
              {strings.conflictKeepServer}
            </Button>
            <Button
              disabled={saving}
              onClick={() => void runDecision(() => onApplyMine(conflict))}
            >
              {strings.conflictApplyMine}
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                setManualItem({ ...conflict.intendedItem })
                setManualOpen(true)
                setError(null)
              }}
              variant="secondary"
            >
              {strings.conflictManualTitle}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}
