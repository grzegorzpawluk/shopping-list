import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Toast } from '../../components/Toast'
import type { ItemChanges, ListRepository } from '../../data/repository'
import type { PendingItemConflict } from '../../data/pendingItemOutbox'
import type { Item } from '../../data/types'
import { FirestoreRepository } from '../../data/firestoreRepository'
import { findDuplicateGroups, mergeQty } from '../../lib/duplicates'
import { groupItemsByCategory } from '../../lib/group'
import { normalizeName } from '../../lib/normalize'
import { sortItems, type ItemSortMode } from '../../lib/sort'
import { strings } from '../../lib/strings'
import { useActions } from '../useActions'
import { CategoryManager } from '../categories/CategoryManager'
import { useCategories } from '../categories/hooks/useCategories'
import { NewMonthDialog } from '../reset/NewMonthDialog'
import { ImportExportDialog } from '../transfer/ImportExportDialog'
import { useAuth } from '../sync/useAuth'
import { useActiveRepository } from '../sync/useActiveRepository'
import { DuplicateDialog } from './DuplicateDialog'
import { ItemConflictDialog } from './ItemConflictDialog'
import { ProductFormModal } from './ProductFormModal'
import { useItems } from './hooks/useItems'

type ItemFilter = 'all' | 'toBuy' | 'bought'
const deletionToastDuration = 5000

interface ItemListProps {
  repository?: ListRepository
  auth?: ReturnType<typeof useAuth>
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
  sequence: number
  timerVersion: number
  restoreError?: string
  isExiting?: boolean
}

function duplicatePairKey(first: Item, second: Item): string {
  return `${normalizeName(first.name)}:${[first.id, second.id].sort().join(':')}`
}

function changedItemFields(current: Item, target: Item): ItemChanges {
  const changes: ItemChanges = {}
  if (current.name !== target.name) changes.name = target.name
  if (current.qty !== target.qty) changes.qty = target.qty
  if (current.unit !== target.unit) changes.unit = target.unit
  if (current.categoryId !== target.categoryId) {
    changes.categoryId = target.categoryId
  }
  if (current.checked !== target.checked) changes.checked = target.checked
  if (current.recurring !== target.recurring) {
    changes.recurring = target.recurring
  }
  if (current.deletedAt !== target.deletedAt) {
    changes.deletedAt = target.deletedAt
  }
  return changes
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

export function ItemList(props: ItemListProps) {
  if (props.auth) {
    return <ItemListContent {...props} auth={props.auth} />
  }
  return <ItemListWithAuth {...props} />
}

function ItemListWithAuth({ repository }: ItemListProps) {
  const auth = useAuth()
  return <ItemListContent auth={auth} repository={repository} />
}

function ItemListContent({
  auth,
  repository,
}: Required<Pick<ItemListProps, 'auth'>> & ItemListProps) {
  const [actionError, setActionError] = useState<string | null>(null)
  const handleRepositoryInitializationError = useCallback(
    () => setActionError(strings.sharedRepositoryUnavailable),
    [],
  )
  const activeRepository = useActiveRepository(
    auth,
    repository,
    handleRepositoryInitializationError,
  )
  const { data: items, hasError, isLoading } = useItems(activeRepository)
  const categoriesQuery = useCategories(activeRepository)
  const actions = useActions(activeRepository)
  const [editingItem, setEditingItem] = useState<Item | null>(null)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)
  const [newMonthOpen, setNewMonthOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [loginDialogOpen, setLoginDialogOpen] = useState(false)
  const [signOutDialogUser, setSignOutDialogUser] =
    useState<ReturnType<typeof useAuth>['user']>(null)
  const signOutDialogOpen =
    auth.status === 'authenticated' && signOutDialogUser === auth.user
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [filter, setFilter] = useState<ItemFilter>('all')
  const [search, setSearch] = useState('')
  const [sortMode, setSortMode] = useState<ItemSortMode>('category')
  const [undoEntries, setUndoEntries] = useState<UndoEntry[]>([])
  const [dismissedDuplicatePairs, setDismissedDuplicatePairs] = useState(
    () => new Set<string>(),
  )
  const [duplicateMergeError, setDuplicateMergeError] = useState<{
    pairKey: string
    error: string
  } | null>(null)
  const [isMergingDuplicate, setIsMergingDuplicate] = useState(false)
  const [itemConflicts, setItemConflicts] = useState<PendingItemConflict[]>([])
  const [deletionUndos, setDeletionUndos] = useState<DeletionUndoEntry[]>([])
  const [restoringDeletionIds, setRestoringDeletionIds] = useState<Set<string>>(
    () => new Set(),
  )
  useEffect(
    () =>
      activeRepository.subscribePendingItemConflicts((conflicts) =>
        setItemConflicts(conflicts),
      ),
    [activeRepository],
  )
  const undoTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const signOutAbortController = useRef<AbortController | null>(null)
  const deletionTimers = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  )
  const deletionUndosRef = useRef<DeletionUndoEntry[]>([])
  const deletionSequence = useRef(0)
  const restoreLocks = useRef(new Set<string>())
  const mergingDuplicateRef = useRef(false)
  const closeEditSheet = useCallback(() => setEditingItem(null), [])
  const duplicateGroups =
    activeRepository instanceof FirestoreRepository && items
      ? findDuplicateGroups(items)
      : []
  let duplicateCandidate: { keep: Item; remove: Item } | null = null
  for (const group of duplicateGroups) {
    for (let firstIndex = 0; firstIndex < group.length; firstIndex += 1) {
      for (
        let secondIndex = firstIndex + 1;
        secondIndex < group.length;
        secondIndex += 1
      ) {
        const first = group[firstIndex]
        const second = group[secondIndex]
        if (!dismissedDuplicatePairs.has(duplicatePairKey(first, second))) {
          duplicateCandidate = { keep: first, remove: second }
          break
        }
      }
      if (duplicateCandidate) {
        break
      }
    }
    if (duplicateCandidate) {
      break
    }
  }
  const duplicateCandidateKey = duplicateCandidate
    ? duplicatePairKey(duplicateCandidate.keep, duplicateCandidate.remove)
    : null
  const duplicateMergeResult = duplicateCandidate
    ? mergeQty(duplicateCandidate.keep, duplicateCandidate.remove)
    : null

  useEffect(
    () => () => {
      signOutAbortController.current?.abort()
      undoTimers.current.forEach((timer) => clearTimeout(timer))
      undoTimers.current.clear()
      deletionTimers.current.forEach((timer) => clearTimeout(timer))
      deletionTimers.current.clear()
    },
    [],
  )

  useEffect(() => {
    if (auth.status !== 'authenticated' || signOutDialogUser !== auth.user) {
      signOutAbortController.current?.abort()
      signOutAbortController.current = null
    }
  }, [auth.status, auth.user, signOutDialogUser])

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

  function updateDeletionUndos(
    update: (entries: DeletionUndoEntry[]) => DeletionUndoEntry[],
  ) {
    const entries = update(deletionUndosRef.current)
    deletionUndosRef.current = entries
    setDeletionUndos(entries)
  }

  function clearDeletionTimer(id: string) {
    const timer = deletionTimers.current.get(id)
    if (timer !== undefined) {
      clearTimeout(timer)
      deletionTimers.current.delete(id)
    }
  }

  function armDeletionTimer(
    entry: DeletionUndoEntry,
    duration = deletionToastDuration,
  ) {
    clearDeletionTimer(entry.id)
    deletionTimers.current.set(
      entry.id,
      setTimeout(() => dismissDeletionToast(entry), duration),
    )
  }

  function removeDeletionUndo(id: string) {
    clearDeletionTimer(id)
    updateDeletionUndos((entries) => entries.filter((entry) => entry.id !== id))
  }

  function dismissDeletionToast(entry: DeletionUndoEntry) {
    const currentEntry = deletionUndosRef.current.find(
      ({ id }) => id === entry.id,
    )
    if (
      !currentEntry ||
      currentEntry.timerVersion !== entry.timerVersion ||
      currentEntry.isExiting
    ) {
      return
    }

    clearDeletionTimer(entry.id)
    updateDeletionUndos((entries) =>
      entries.map((current) =>
        current.id === entry.id ? { ...current, isExiting: true } : current,
      ),
    )
    deletionTimers.current.set(
      entry.id,
      setTimeout(() => removeDeletionUndo(entry.id), 120),
    )
  }

  function scheduleDeletionUndo(item: Item, sequence: number) {
    const entry: DeletionUndoEntry = {
      id: crypto.randomUUID(),
      item: {
        ...item,
        revision: (item.revision ?? 0) + 1,
      },
      sequence,
      timerVersion: 0,
    }
    updateDeletionUndos((current) => {
      const sorted = [...current, entry].sort(
        (left, right) => left.sequence - right.sequence,
      )
      const overflow = sorted.slice(0, Math.max(0, sorted.length - 3))
      overflow.forEach(({ id }) => clearDeletionTimer(id))
      return sorted.slice(-3)
    })
    if (deletionUndosRef.current.some(({ id }) => id === entry.id)) {
      armDeletionTimer(entry)
    }
  }

  async function handleToggle(item: Item, checked: boolean): Promise<boolean> {
    try {
      await actions.updateItem(item.id, { checked }, item.revision ?? 0, item)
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
      await actions.updateItem(
        item.id,
        { qty: quantity },
        item.revision ?? 0,
        item,
      )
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
      await actions.softDeleteItem(item.id, item.revision ?? 0, item)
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
    clearDeletionTimer(entry.id)
    setRestoringDeletionIds((current) => new Set(current).add(entry.id))
    updateDeletionUndos((entries) =>
      entries.map((current) =>
        current.id === entry.id
          ? { ...current, restoreError: undefined }
          : current,
      ),
    )
    try {
      await actions.updateItem(
        entry.item.id,
        { deletedAt: null },
        entry.item.revision ?? 0,
        entry.item,
      )
      setActionError(null)
      if (deletionUndosRef.current.some(({ id }) => id === entry.id)) {
        dismissDeletionToast(entry)
      }
    } catch (error: unknown) {
      const activeEntry = deletionUndosRef.current.find(
        ({ id }) => id === entry.id,
      )
      if (activeEntry) {
        const retryEntry = {
          ...activeEntry,
          timerVersion: activeEntry.timerVersion + 1,
          restoreError: getErrorMessage(error, strings.itemRestoreFailed),
        }
        updateDeletionUndos((entries) =>
          entries.map((current) =>
            current.id === entry.id ? retryEntry : current,
          ),
        )
        armDeletionTimer(retryEntry)
      }
    } finally {
      restoreLocks.current.delete(entry.id)
      setRestoringDeletionIds((current) => {
        const next = new Set(current)
        next.delete(entry.id)
        return next
      })
    }
  }

  async function handleUndo(entry: UndoEntry) {
    clearUndoTimer(entry.id)
    try {
      const currentItems = new Map(
        (await activeRepository.getItems()).map((item) => [item.id, item]),
      )
      const updates = entry.items.map((target) => {
        const current = currentItems.get(target.id)
        if (!current) {
          throw new Error(`Cannot restore item "${target.id}": item not found.`)
        }
        return {
          id: target.id,
          changes: changedItemFields(current, target),
          expectedRevision: current.revision ?? 0,
          baseItem: current,
        }
      })
      await actions.updateItems(updates)
      setUndoEntries((current) =>
        current.filter((pendingEntry) => pendingEntry.id !== entry.id),
      )
      setActionError(null)
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, strings.itemRestoreFailed))
      scheduleUndo(entry.items, entry.message)
    }
  }

  async function keepServerConflict(conflict: PendingItemConflict) {
    await activeRepository.discardPendingItemConflict(conflict.operationId)
  }

  async function applyConflictVersion(
    conflict: PendingItemConflict,
    target: Item,
  ) {
    const serverItem = conflict.serverItem
    const changes = changedItemFields(serverItem, target)
    if (Object.keys(changes).length > 0) {
      await actions.updateItem(
        conflict.itemId,
        changes,
        serverItem.revision ?? 0,
        serverItem,
      )
    }
    await activeRepository.discardPendingItemConflict(conflict.operationId)
  }

  async function applyMineConflict(conflict: PendingItemConflict) {
    await applyConflictVersion(conflict, conflict.intendedItem)
  }

  async function applyManualConflict(
    conflict: PendingItemConflict,
    manualItem: Item,
  ) {
    await applyConflictVersion(conflict, manualItem)
  }

  function dismissDuplicate(keepSeparate: boolean) {
    if (!duplicateCandidate) {
      return
    }

    setDismissedDuplicatePairs((current) => {
      const next = new Set(current)
      next.add(
        duplicatePairKey(duplicateCandidate.keep, duplicateCandidate.remove),
      )
      if (keepSeparate) {
        const group = duplicateGroups.find(
          (candidate) =>
            normalizeName(candidate[0].name) ===
            normalizeName(duplicateCandidate.keep.name),
        )
        if (group) {
          for (let firstIndex = 0; firstIndex < group.length; firstIndex += 1) {
            for (
              let secondIndex = firstIndex + 1;
              secondIndex < group.length;
              secondIndex += 1
            ) {
              next.add(duplicatePairKey(group[firstIndex], group[secondIndex]))
            }
          }
        }
      }
      return next
    })
    setDuplicateMergeError(null)
  }

  async function handleMergeSyncedDuplicate() {
    if (!duplicateCandidate || mergingDuplicateRef.current) {
      return
    }

    const { keep, remove } = duplicateCandidate
    const pairKey = duplicatePairKey(keep, remove)
    mergingDuplicateRef.current = true
    setIsMergingDuplicate(true)
    setDuplicateMergeError(null)
    try {
      await actions.mergeItems(keep.id, remove.id)
      setDismissedDuplicatePairs((current) => new Set(current).add(pairKey))
    } catch (error: unknown) {
      setDuplicateMergeError({
        pairKey,
        error: getErrorMessage(error, strings.itemMergeFailed),
      })
    } finally {
      mergingDuplicateRef.current = false
      setIsMergingDuplicate(false)
    }
  }

  function cancelSignOut() {
    if (auth.isBusy && !auth.isWaitingForSync) {
      return
    }
    signOutAbortController.current?.abort()
    signOutAbortController.current = null
    setSignOutDialogUser(null)
    auth.clearError()
  }

  function confirmSignOut() {
    if (signOutAbortController.current) {
      return
    }
    const controller = new AbortController()
    signOutAbortController.current = controller
    const waitForRepositoryWrites =
      activeRepository instanceof FirestoreRepository
        ? () => activeRepository.waitForPendingWrites()
        : undefined
    void auth
      .signOut(controller.signal, waitForRepositoryWrites)
      .then((signedOut) => {
        if (signedOut) {
          signOutAbortController.current = null
          setSignOutDialogUser(null)
          setLoginDialogOpen(false)
        }
      })
      .catch((error: unknown) => {
        setActionError(getErrorMessage(error, strings.authSignOutFailed))
      })
      .finally(() => {
        if (signOutAbortController.current === controller) {
          signOutAbortController.current = null
        }
      })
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
            <div className="absolute right-0 z-20 mt-1 max-h-[min(80dvh,36rem)] w-64 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[var(--ui-control-radius)] border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <div>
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
              <section
                aria-labelledby="shared-list-heading"
                className="mt-1 border-t border-slate-200 px-2 pb-1 pt-3 dark:border-slate-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="flex min-w-0 items-center gap-2 text-sm font-semibold"
                    id="shared-list-heading"
                  >
                    <svg
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.7"
                      viewBox="0 0 24 24"
                    >
                      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="10" cy="7" r="4" />
                      <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                    <span className="truncate">{strings.sharedList}</span>
                  </h3>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {auth.status === 'loading' ||
                    auth.status === 'authorization-pending'
                      ? strings.checkingAccount
                      : activeRepository instanceof FirestoreRepository
                        ? strings.sharedList
                        : strings.localListLabel}
                  </span>
                </div>
                {auth.status === 'authenticated' ? (
                  <>
                    <p className="mt-2 break-all text-xs text-slate-700 dark:text-slate-300">
                      {auth.user.email}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {strings.authSignedInLocalNotice}
                    </p>
                    <button
                      className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 dark:hover:bg-slate-800"
                      onClick={() => {
                        setSignOutDialogUser(auth.user)
                        setLoginDialogOpen(false)
                        setActionsMenuOpen(false)
                        auth.clearError()
                      }}
                      type="button"
                    >
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                      >
                        <path d="M10 17l5-5-5-5M15 12H3" />
                        <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                      </svg>
                      {strings.signOut}
                    </button>
                  </>
                ) : auth.status === 'loading' ||
                  auth.status === 'authorization-pending' ? (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    {strings.sharedListLocalDescription}
                  </p>
                ) : (
                  <>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                      {strings.sharedListLocalDescription}
                    </p>
                    <button
                      className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 dark:hover:bg-slate-800"
                      onClick={() => {
                        auth.clearError()
                        setLoginDialogOpen(true)
                        setActionsMenuOpen(false)
                      }}
                      type="button"
                    >
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                      >
                        <path d="M10 17l5-5-5-5M15 12H3" />
                        <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                      </svg>
                      {strings.signIn}
                    </button>
                  </>
                )}
                {auth.error && (
                  <p
                    className="mt-2 text-xs text-red-700 dark:text-red-300"
                    role="alert"
                  >
                    {auth.error}
                  </p>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
      {deletionUndos.length > 0 && (
        <div className="pointer-events-none fixed right-[calc(env(safe-area-inset-right)+0.75rem)] top-[calc(env(safe-area-inset-top)+0.75rem)] z-[60] flex w-[calc(100vw-env(safe-area-inset-left)-env(safe-area-inset-right)-1.5rem)] max-w-sm flex-col gap-2">
          {deletionUndos.map((entry) => {
            const isRestoring = restoringDeletionIds.has(entry.id)
            return (
              <Toast
                durationMs={deletionToastDuration}
                errorMessage={entry.restoreError}
                exiting={entry.isExiting}
                floating
                key={`${entry.id}-${entry.timerVersion}`}
                message={strings.itemDeletedMessage(entry.item.name)}
                onClose={() => closeDeletionToast(entry)}
                onUndo={() => void restoreDeletedItem(entry)}
                stacked
                title={strings.itemDeletedTitle}
                closeDisabled={isRestoring || entry.isExiting}
                undoDisabled={isRestoring || entry.isExiting}
                progressPaused={isRestoring || entry.isExiting}
              />
            )
          })}
        </div>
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
      {itemConflicts.length > 0 && (
        <ItemConflictDialog
          categories={categories}
          conflicts={itemConflicts}
          onApplyManual={(conflict, manualItem) =>
            applyManualConflict(conflict, manualItem)
          }
          onApplyMine={(conflict) => applyMineConflict(conflict)}
          onClose={() => undefined}
          onKeepServer={(conflict) => keepServerConflict(conflict)}
          open
        />
      )}
      {duplicateCandidate && duplicateMergeResult && (
        <DuplicateDialog
          description={strings.duplicateSyncedDescription(
            duplicateCandidate.keep.name,
            duplicateCandidate.keep.qty,
            duplicateCandidate.keep.unit,
          )}
          error={
            duplicateMergeError?.pairKey === duplicateCandidateKey
              ? duplicateMergeError.error
              : null
          }
          existing={duplicateCandidate.keep}
          incoming={duplicateCandidate.remove}
          isSaving={isMergingDuplicate}
          mergeLabel={strings.mergeProducts}
          mergeResult={duplicateMergeResult}
          onCancel={() => dismissDuplicate(false)}
          onMerge={() => void handleMergeSyncedDuplicate()}
          onSeparate={() => dismissDuplicate(true)}
          separateLabel={strings.duplicateKeepSeparate}
        />
      )}
      {editingItem && (
        <ProductFormModal
          initialProduct={editingItem}
          key={editingItem.id}
          mode="edit"
          onMergeUndo={(undoItems, message) => scheduleUndo(undoItems, message)}
          onClose={closeEditSheet}
          open
          repository={activeRepository}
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
          repository={activeRepository}
        />
      )}
      {transferOpen && (
        <ImportExportDialog
          onClose={() => setTransferOpen(false)}
          open={transferOpen}
          repository={activeRepository}
        />
      )}
      {categoryManagerOpen && (
        <CategoryManager
          onClose={() => setCategoryManagerOpen(false)}
          open={categoryManagerOpen}
          repository={activeRepository}
        />
      )}
      {loginDialogOpen && auth.status !== 'authenticated' && (
        <Dialog
          onClose={() => {
            setLoginDialogOpen(false)
            auth.clearError()
          }}
          open={loginDialogOpen}
          title={
            auth.error === strings.authNotAllowed
              ? strings.authAccessDeniedTitle
              : strings.enableSharedListTitle
          }
        >
          <div className="space-y-4">
            {auth.error === strings.authNotAllowed ? (
              <>
                <p
                  className="text-sm text-red-700 dark:text-red-300"
                  role="alert"
                >
                  {strings.authAccessDeniedMessage}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {strings.authAccessDeniedLocalDescription}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {strings.sharedListLoginDescription}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {strings.sharedListLocalUseDescription}
                </p>
              </>
            )}
            <Button
              className="w-full"
              disabled={auth.isBusy}
              onClick={() => void auth.signInWithGoogle()}
            >
              {auth.isBusy
                ? strings.signingIn
                : auth.error === strings.authNotAllowed
                  ? strings.chooseAnotherGoogleAccount
                  : strings.continueWithGoogle}
            </Button>
            {auth.error === strings.authNotAllowed && (
              <Button
                className="w-full"
                onClick={() => {
                  setLoginDialogOpen(false)
                  auth.clearError()
                }}
                variant="secondary"
              >
                {strings.continueLocally}
              </Button>
            )}
            {auth.error && auth.error !== strings.authNotAllowed && (
              <p
                className="text-sm text-red-700 dark:text-red-300"
                role="alert"
              >
                {auth.error}
              </p>
            )}
          </div>
        </Dialog>
      )}
      {signOutDialogOpen && (
        <Dialog
          closeOnBackdrop={!auth.isBusy || auth.isWaitingForSync}
          closeOnEscape={!auth.isBusy || auth.isWaitingForSync}
          onClose={cancelSignOut}
          open={signOutDialogOpen}
          title={strings.signOutConfirmationTitle}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              {strings.signOutConfirmation}
            </p>
            {auth.isWaitingForSync && (
              <p
                className="text-sm text-slate-600 dark:text-slate-400"
                role="status"
              >
                {strings.waitingForSync}
              </p>
            )}
            {auth.error && (
              <p
                className="text-sm text-red-700 dark:text-red-300"
                role="alert"
              >
                {auth.error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                disabled={auth.isBusy && !auth.isWaitingForSync}
                onClick={cancelSignOut}
                variant="secondary"
              >
                {strings.cancel}
              </Button>
              <Button
                disabled={auth.isBusy}
                onClick={confirmSignOut}
                variant="danger"
              >
                {auth.isWaitingForSync
                  ? strings.waitingForSync
                  : auth.isBusy
                    ? strings.signingOut
                    : strings.signOut}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
