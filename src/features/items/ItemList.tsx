import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Toast } from '../../components/Toast'
import type { Item } from '../../data/types'
import type { ListRepository } from '../../data/repository'
import { groupItemsByCategory } from '../../lib/group'
import { normalizeName } from '../../lib/normalize'
import { sortItems, type ItemSortMode } from '../../lib/sort'
import { strings } from '../../lib/strings'
import { useActions } from '../useActions'
import { CategoryManager } from '../categories/CategoryManager'
import { useCategories } from '../categories/hooks/useCategories'
import { NewMonthDialog } from '../reset/NewMonthDialog'
import { ImportExportDialog } from '../transfer/ImportExportDialog'
import { ProductFormModal } from './ProductFormModal'
import { useItems } from './hooks/useItems'

type ItemFilter = 'all' | 'toBuy' | 'bought'
const deletionToastDuration = 5000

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

interface DeletionUndoEntry {
  id: string
  item: Item
  timerVersion: number
  isExiting?: boolean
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
      className={`rounded-[var(--ui-control-radius)] border px-2 py-1.5 ${
        checked
          ? 'border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:flex sm:flex-wrap">
        <label className="col-span-2 flex min-h-11 min-w-0 cursor-pointer items-center gap-2 py-1 sm:flex-1">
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
            className={`min-w-0 flex-1 break-words text-sm leading-5 sm:text-base ${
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
          className="flex items-center gap-1 justify-self-start"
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

        <div className="flex justify-end gap-1.5 sm:contents">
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
      </div>
    </li>
  )
}

export function ItemList({ repository }: ItemListProps) {
  const { data: items, hasError, isLoading } = useItems(repository)
  const categoriesQuery = useCategories(repository)
  const actions = useActions(repository)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editingItem, setEditingItem] = useState<Item | null>(null)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)
  const [newMonthOpen, setNewMonthOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [filter, setFilter] = useState<ItemFilter>('all')
  const [search, setSearch] = useState('')
  const [sortMode, setSortMode] = useState<ItemSortMode>('category')
  const [undoEntries, setUndoEntries] = useState<UndoEntry[]>([])
  const [deletionUndo, setDeletionUndo] = useState<DeletionUndoEntry | null>(
    null,
  )
  const [deletionRestoreError, setDeletionRestoreError] = useState<
    string | null
  >(null)
  const [restoringDeletionId, setRestoringDeletionId] = useState<string | null>(
    null,
  )
  const undoTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const deletionTimer = useRef<{
    id: string
    timer: ReturnType<typeof setTimeout>
  } | null>(null)
  const deletionUndoRef = useRef<DeletionUndoEntry | null>(null)
  const deletionSequence = useRef(0)
  const latestDisplayedDeletionSequence = useRef(0)
  const restoreLocks = useRef(new Set<string>())
  const closeEditSheet = useCallback(() => setEditingItem(null), [])

  useEffect(
    () => () => {
      undoTimers.current.forEach((timer) => clearTimeout(timer))
      undoTimers.current.clear()
      if (deletionTimer.current) {
        clearTimeout(deletionTimer.current.timer)
        deletionTimer.current = null
      }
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

  function scheduleUndo(items: Item[], message: string, duration = 5000) {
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
      }, duration),
    )
  }

  function setActiveDeletionUndo(entry: DeletionUndoEntry | null) {
    deletionUndoRef.current = entry
    setDeletionUndo(entry)
    if (!entry) {
      setDeletionRestoreError(null)
    }
  }

  function clearDeletionTimer(expectedId?: string) {
    const activeTimer = deletionTimer.current
    if (!activeTimer || (expectedId && activeTimer.id !== expectedId)) {
      return
    }

    clearTimeout(activeTimer.timer)
    deletionTimer.current = null
  }

  function armDeletionTimer(
    entry: DeletionUndoEntry,
    duration = deletionToastDuration,
  ) {
    clearDeletionTimer()
    deletionTimer.current = {
      id: entry.id,
      timer: setTimeout(() => {
        dismissDeletionToast(entry)
      }, duration),
    }
  }

  function dismissDeletionToast(entry: DeletionUndoEntry) {
    if (
      deletionUndoRef.current?.id !== entry.id ||
      deletionUndoRef.current.timerVersion !== entry.timerVersion ||
      deletionUndoRef.current.isExiting
    ) {
      return
    }

    clearDeletionTimer(entry.id)
    setActiveDeletionUndo({ ...entry, isExiting: true })
    deletionTimer.current = {
      id: entry.id,
      timer: setTimeout(() => {
        if (
          deletionUndoRef.current?.id === entry.id &&
          deletionUndoRef.current.isExiting
        ) {
          setActiveDeletionUndo(null)
        }
        clearDeletionTimer(entry.id)
      }, 120),
    }
  }

  function scheduleDeletionUndo(item: Item, sequence: number) {
    if (sequence <= latestDisplayedDeletionSequence.current) {
      return
    }

    latestDisplayedDeletionSequence.current = sequence
    setDeletionRestoreError(null)
    const entry: DeletionUndoEntry = {
      id: crypto.randomUUID(),
      item,
      timerVersion: 0,
    }
    setActiveDeletionUndo(entry)
    armDeletionTimer(entry)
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
    const sequence = ++deletionSequence.current
    try {
      await actions.softDeleteItem(item.id)
      setActionError(null)
      scheduleDeletionUndo(item, sequence)
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, strings.itemDeleteFailed))
    }
  }

  function closeDeletionToast(entry: DeletionUndoEntry) {
    dismissDeletionToast(entry)
  }

  async function restoreDeletedItem(entry: DeletionUndoEntry) {
    if (restoreLocks.current.has(entry.id)) {
      return
    }

    restoreLocks.current.add(entry.id)
    setRestoringDeletionId(entry.id)
    clearDeletionTimer(entry.id)
    try {
      await actions.bulkApply({
        items: [updateItem(entry.item, { deletedAt: null })],
      })
      setActionError(null)
      setDeletionRestoreError(null)
      if (deletionUndoRef.current?.id === entry.id) {
        dismissDeletionToast(entry)
      }
    } catch (error: unknown) {
      setDeletionRestoreError(getErrorMessage(error, strings.itemRestoreFailed))
      const activeEntry = deletionUndoRef.current
      if (activeEntry?.id === entry.id) {
        const retryEntry = {
          ...activeEntry,
          timerVersion: activeEntry.timerVersion + 1,
        }
        setActiveDeletionUndo(retryEntry)
        armDeletionTimer(retryEntry)
      }
    } finally {
      restoreLocks.current.delete(entry.id)
      setRestoringDeletionId((current) =>
        current === entry.id ? null : current,
      )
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

  if (isLoading || categoriesQuery.isLoading) {
    return <p role="status">{strings.loadingItems}</p>
  }

  if (hasError || !items) {
    return <p role="alert">{strings.itemsUnavailable}</p>
  }

  if (categoriesQuery.hasError || !categoriesQuery.data) {
    return <p role="alert">{strings.categoriesUnavailable}</p>
  }

  const categories = categoriesQuery.data
  const normalizedSearch = normalizeName(search)
  const visibleItems = items.filter((item) => {
    const matchesFilter =
      filter === 'all' ||
      (filter === 'toBuy' && !item.checked) ||
      (filter === 'bought' && item.checked)
    return matchesFilter && normalizeName(item.name).includes(normalizedSearch)
  })
  const sortedItems = sortItems(visibleItems, categories, sortMode)
  const groups =
    sortMode === 'category' ? groupItemsByCategory(sortedItems) : []
  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  )
  const allCategoryIds = groups.map((group) => group.categoryId)
  const allCategoriesCollapsed =
    allCategoryIds.length > 0 &&
    allCategoryIds.every((categoryId) => collapsedCategoryIds.has(categoryId))

  return (
    <section
      aria-labelledby="items-heading"
      className="mx-auto max-w-3xl px-3 sm:px-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold sm:text-lg" id="items-heading">
          {strings.itemsSection}
        </h2>
        <div className="relative">
          <Button
            aria-expanded={actionsMenuOpen}
            aria-label={strings.moreActions}
            onClick={() => setActionsMenuOpen((open) => !open)}
            variant="secondary"
          >
            ⋮
          </Button>
          {actionsMenuOpen && (
            <div className="absolute right-0 z-20 mt-1 w-52 rounded-[var(--ui-control-radius)] border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <button
                className="min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                onClick={() => {
                  setCategoryManagerOpen(true)
                  setActionsMenuOpen(false)
                }}
                type="button"
              >
                {strings.categoryManager}
              </button>
              <button
                className="min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                onClick={() => {
                  setNewMonthOpen(true)
                  setActionsMenuOpen(false)
                }}
                type="button"
              >
                {strings.newMonthMenu}
              </button>
              <button
                className="min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                onClick={() => {
                  setTransferOpen(true)
                  setActionsMenuOpen(false)
                }}
                type="button"
              >
                {strings.transferTitle}
              </button>
            </div>
          )}
        </div>
      </div>
      {deletionUndo && (
        <Toast
          durationMs={deletionToastDuration}
          errorMessage={deletionRestoreError}
          exiting={deletionUndo.isExiting}
          floating
          key={`${deletionUndo.id}-${deletionUndo.timerVersion}`}
          message={strings.itemDeletedMessage(deletionUndo.item.name)}
          onClose={() => closeDeletionToast(deletionUndo)}
          onUndo={() => void restoreDeletedItem(deletionUndo)}
          title={strings.itemDeletedTitle}
          closeDisabled={
            restoringDeletionId === deletionUndo.id || deletionUndo.isExiting
          }
          undoDisabled={
            restoringDeletionId === deletionUndo.id || deletionUndo.isExiting
          }
          progressPaused={
            restoringDeletionId === deletionUndo.id || deletionUndo.isExiting
          }
        />
      )}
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
        <>
          <div className="mb-4 space-y-3">
            <label className="block">
              <span className="sr-only">{strings.searchItems}</span>
              <input
                aria-label={strings.searchItems}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder={strings.searchItems}
                type="search"
                value={search}
              />
            </label>

            <fieldset className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
              <legend className="sr-only">{strings.itemFilter}</legend>
              {(
                [
                  ['all', strings.filterAll],
                  ['toBuy', strings.filterToBuy],
                  ['bought', strings.filterBought],
                ] as const
              ).map(([value, label]) => (
                <label
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--ui-control-radius)] border px-1 text-sm sm:justify-start sm:px-3 ${
                    filter === value
                      ? 'border-blue-700 bg-blue-50 dark:bg-blue-950'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  key={value}
                >
                  <input
                    checked={filter === value}
                    className="size-4 accent-blue-700"
                    name="item-filter"
                    onChange={() => setFilter(value)}
                    type="radio"
                    value={value}
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <span>{strings.sortBy}</span>
              <select
                aria-label={strings.sortBy}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                onChange={(event) => {
                  if (
                    event.currentTarget.value === 'category' ||
                    event.currentTarget.value === 'nameAsc' ||
                    event.currentTarget.value === 'nameDesc' ||
                    event.currentTarget.value === 'createdAtAsc' ||
                    event.currentTarget.value === 'createdAtDesc'
                  ) {
                    setSortMode(event.currentTarget.value)
                  }
                }}
                value={sortMode}
              >
                <option value="category">{strings.sortByCategory}</option>
                <option value="nameAsc">{strings.sortByNameAsc}</option>
                <option value="nameDesc">{strings.sortByNameDesc}</option>
                <option value="createdAtAsc">
                  {strings.sortByCreatedAtAsc}
                </option>
                <option value="createdAtDesc">
                  {strings.sortByCreatedAtDesc}
                </option>
              </select>
            </label>
            {sortMode === 'category' && allCategoryIds.length > 0 && (
              <Button
                className="w-full"
                onClick={() => {
                  setCollapsedCategoryIds(
                    allCategoriesCollapsed
                      ? new Set()
                      : new Set(allCategoryIds),
                  )
                }}
                variant="secondary"
              >
                {allCategoriesCollapsed
                  ? strings.expandAllCategories
                  : strings.collapseAllCategories}
              </Button>
            )}
          </div>

          {sortedItems.length === 0 ? (
            <p className="text-slate-600 dark:text-slate-300" role="status">
              {strings.noMatchingItems}
            </p>
          ) : sortMode !== 'category' ? (
            <ul aria-label={strings.itemsList} className="space-y-2">
              {sortedItems.map((item) => (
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
          ) : (
            <div aria-label={strings.itemsList} className="space-y-4">
              {groups.map((group) => {
                const category = categoriesById.get(group.categoryId)
                const categoryName = category?.name ?? strings.unknownCategory
                const isCollapsed = collapsedCategoryIds.has(group.categoryId)
                const checkedCount = group.items.filter(
                  (item) => item.checked,
                ).length
                const listId = `items-${group.categoryId}`

                return (
                  <section
                    aria-labelledby={`heading-${group.categoryId}`}
                    className="space-y-2"
                    key={group.categoryId}
                  >
                    <h3 id={`heading-${group.categoryId}`}>
                      <Button
                        aria-controls={listId}
                        aria-expanded={!isCollapsed}
                        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left"
                        onClick={() =>
                          setCollapsedCategoryIds((current) => {
                            const next = new Set(current)
                            if (next.has(group.categoryId)) {
                              next.delete(group.categoryId)
                            } else {
                              next.add(group.categoryId)
                            }
                            return next
                          })
                        }
                        variant="secondary"
                      >
                        <span>{categoryName}</span>
                        <span className="text-sm font-normal">
                          {strings.categoryCount(
                            checkedCount,
                            group.items.length,
                          )}
                        </span>
                      </Button>
                    </h3>
                    <ul
                      aria-label={`${categoryName} — ${strings.itemsList}`}
                      className="space-y-2"
                      hidden={isCollapsed}
                      id={listId}
                    >
                      {group.items.map((item) => (
                        <ItemRow
                          item={item}
                          key={`${item.id}:${item.checked}`}
                          onDelete={(selectedItem) =>
                            void handleDelete(selectedItem)
                          }
                          onEdit={setEditingItem}
                          onToggle={handleToggle}
                          onQuantityChange={handleQuantityChange}
                        />
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}
      {actionError && (
        <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
          {actionError}
        </p>
      )}
      {editingItem && (
        <ProductFormModal
          initialProduct={editingItem}
          key={editingItem.id}
          mode="edit"
          onMergeUndo={(undoItems, message) => scheduleUndo(undoItems, message)}
          onClose={closeEditSheet}
          open
          repository={repository}
        />
      )}
      {newMonthOpen && (
        <NewMonthDialog
          items={items}
          onApplied={(beforeReset, message) =>
            scheduleUndo(beforeReset, message, 10000)
          }
          onClose={() => setNewMonthOpen(false)}
          open={newMonthOpen}
          repository={repository}
        />
      )}
      {transferOpen && (
        <ImportExportDialog
          onClose={() => setTransferOpen(false)}
          open={transferOpen}
          repository={repository}
        />
      )}
      {categoryManagerOpen && (
        <CategoryManager
          onClose={() => setCategoryManagerOpen(false)}
          open={categoryManagerOpen}
          repository={repository}
        />
      )}
    </section>
  )
}
