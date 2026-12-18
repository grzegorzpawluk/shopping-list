import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Toast } from '../../components/Toast'
import type { Item } from '../../data/types'
import type { ListRepository } from '../../data/repository'
import { strings } from '../../lib/strings'
import { useActions } from '../useActions'
import { EditItemSheet } from './EditItemSheet'
import { useItems } from './hooks/useItems'

interface ItemListProps {
  repository?: ListRepository
}

interface ItemRowProps {
  item: Item
  onEdit: (item: Item) => void
  onDelete: (item: Item) => void
  onToggle: (item: Item, checked: boolean) => Promise<boolean>
  onQuantityChange: (item: Item, quantity: number) => Promise<boolean>
}

interface UndoEntry {
  id: string
  message: string
  items: Item[]
}

function updateItem(item: Item, changes: Partial<Item>): Item {
  return {
    ...item,
    ...changes,
    updatedAt: Date.now(),
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function ItemRow({
  item,
  onEdit,
  onDelete,
  onToggle,
  onQuantityChange,
}: ItemRowProps) {
  const [optimisticChecked, setOptimisticChecked] = useState<boolean | null>(
    null,
  )
  const [isUpdatingQuantity, setIsUpdatingQuantity] = useState(false)
  const checked = optimisticChecked ?? item.checked

  async function handleToggle(nextChecked: boolean) {
    setOptimisticChecked(nextChecked)
    const saved = await onToggle(item, nextChecked)

    if (!saved) {
      setOptimisticChecked(item.checked)
    }
  }

  async function handleQuantityChange(delta: number) {
    if (isUpdatingQuantity || item.qty + delta <= 0) {
      return
    }

    setIsUpdatingQuantity(true)
    try {
      await onQuantityChange(item, item.qty + delta)
    } finally {
      setIsUpdatingQuantity(false)
    }
  }

  return (
    <li
      className={`rounded-lg border p-1 ${
        checked
          ? 'border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 p-2">
          <input
            aria-label={
              checked
                ? strings.markAsToBuy(item.name)
                : strings.markAsBought(item.name)
            }
            checked={checked}
            className="size-5 shrink-0 accent-blue-700"
            onChange={(event) => {
              void handleToggle(event.currentTarget.checked)
            }}
            type="checkbox"
          />
          <span
            className={`min-w-0 flex-1 ${
              checked
                ? 'text-slate-500 line-through dark:text-slate-400'
                : 'text-slate-950 dark:text-white'
            }`}
          >
            {item.name}
          </span>
        </label>

        <div
          aria-label={strings.quantityControls(item.name)}
          className="flex items-center gap-1"
          role="group"
        >
          <Button
            aria-label={strings.decreaseQuantity(item.name)}
            className="w-11 px-0"
            disabled={isUpdatingQuantity || item.qty <= 1}
            onClick={() => void handleQuantityChange(-1)}
            variant="secondary"
          >
            −
          </Button>
          <span className="min-w-14 text-center text-sm">
            {item.qty} {item.unit}
          </span>
          <Button
            aria-label={strings.increaseQuantity(item.name)}
            className="w-11 px-0"
            disabled={isUpdatingQuantity}
            onClick={() => void handleQuantityChange(1)}
            variant="secondary"
          >
            +
          </Button>
        </div>

        <Button
          aria-label={strings.editItem(item.name)}
          className="px-2 text-sm"
          onClick={() => onEdit(item)}
          variant="secondary"
        >
          {strings.edit}
        </Button>
        <Button
          aria-label={strings.deleteItem(item.name)}
          className="px-2 text-sm"
          onClick={() => onDelete(item)}
          variant="danger"
        >
          {strings.delete}
        </Button>
      </div>
    </li>
  )
}

export function ItemList({ repository }: ItemListProps) {
  const { data: items, hasError, isLoading } = useItems(repository)
  const actions = useActions(repository)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editingItem, setEditingItem] = useState<Item | null>(null)
  const [undoEntries, setUndoEntries] = useState<UndoEntry[]>([])
  const undoTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const closeEditSheet = useCallback(() => setEditingItem(null), [])

  useEffect(
    () => () => {
      undoTimers.current.forEach((timer) => clearTimeout(timer))
      undoTimers.current.clear()
    },
    [],
  )

  function clearUndoTimer(entryId: string) {
    const timer = undoTimers.current.get(entryId)
    if (timer !== undefined) {
      clearTimeout(timer)
      undoTimers.current.delete(entryId)
    }
  }

  function scheduleUndo(items: Item[], message: string) {
    const entry: UndoEntry = {
      id: crypto.randomUUID(),
      message,
      items,
    }
    setUndoEntries((current) => [...current, entry])
    undoTimers.current.set(
      entry.id,
      setTimeout(() => {
        setUndoEntries((current) =>
          current.filter((pendingEntry) => pendingEntry.id !== entry.id),
        )
        undoTimers.current.delete(entry.id)
      }, 5000),
    )
  }

  async function handleToggle(item: Item, checked: boolean): Promise<boolean> {
    try {
      await actions.upsertItem(updateItem(item, { checked }))
      setActionError(null)
      return true
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, strings.itemSaveFailed))
      return false
    }
  }

  async function handleQuantityChange(
    item: Item,
    quantity: number,
  ): Promise<boolean> {
    try {
      await actions.upsertItem(updateItem(item, { qty: quantity }))
      setActionError(null)
      return true
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, strings.itemSaveFailed))
      return false
    }
  }

  async function handleDelete(item: Item) {
    try {
      await actions.softDeleteItem(item.id)
      setActionError(null)
      scheduleUndo([item], strings.itemDeleted(item.name))
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, strings.itemDeleteFailed))
    }
  }

  async function handleUndo(entry: UndoEntry) {
    clearUndoTimer(entry.id)
    try {
      await actions.bulkApply({
        items: entry.items.map((item) => updateItem(item, {})),
      })
      setUndoEntries((current) =>
        current.filter((pendingEntry) => pendingEntry.id !== entry.id),
      )
      setActionError(null)
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, strings.itemRestoreFailed))
      scheduleUndo(entry.items, entry.message)
    }
  }

  if (isLoading) {
    return <p role="status">{strings.loadingItems}</p>
  }

  if (hasError || !items) {
    return <p role="alert">{strings.itemsUnavailable}</p>
  }

  return (
    <section aria-labelledby="items-heading" className="mx-auto max-w-xl px-4">
      <h2 className="mb-3 text-lg font-semibold" id="items-heading">
        {strings.itemsSection}
      </h2>
      {undoEntries.length > 0 && (
        <div className="mb-3 space-y-2">
          {undoEntries.map((entry) => (
            <Toast
              key={entry.id}
              message={entry.message}
              onUndo={() => void handleUndo(entry)}
            />
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-slate-600 dark:text-slate-300" role="status">
          {strings.emptyList}
        </p>
      ) : (
        <ul aria-label={strings.itemsList} className="space-y-2">
          {items.map((item) => (
            <ItemRow
              item={item}
              key={`${item.id}:${item.checked}`}
              onDelete={(selectedItem) => void handleDelete(selectedItem)}
              onEdit={setEditingItem}
              onToggle={handleToggle}
              onQuantityChange={handleQuantityChange}
            />
          ))}
        </ul>
      )}
      {actionError && (
        <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
          {actionError}
        </p>
      )}
      {editingItem && (
        <EditItemSheet
          item={editingItem}
          key={editingItem.id}
          onMergeUndo={(undoItems, message) => scheduleUndo(undoItems, message)}
          onClose={closeEditSheet}
          repository={repository}
        />
      )}
    </section>
  )
}
