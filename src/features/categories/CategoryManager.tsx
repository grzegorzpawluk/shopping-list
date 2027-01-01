import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Sheet } from '../../components/Sheet'
import type { Category, Item } from '../../data/types'
import type { ListRepository } from '../../data/repository'
import { normalizeName } from '../../lib/normalize'
import { strings } from '../../lib/strings'
import { useActions } from '../useActions'
import { useItems } from '../items/hooks/useItems'
import { useCategories } from './hooks/useCategories'

interface CategoryManagerProps {
  open: boolean
  onClose: () => void
  repository?: ListRepository
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function createCategory(name: string, order: number): Category {
  const timestamp = Date.now()
  return {
    id: crypto.randomUUID(),
    name,
    order,
    updatedAt: timestamp,
    deletedAt: null,
  }
}

function renameCategory(category: Category, name: string): Category {
  return {
    ...category,
    name,
    updatedAt: Date.now(),
  }
}

function reorderCategories(categories: Category[]): Category[] {
  const timestamp = Date.now()
  return categories.map((category, order) => ({
    ...category,
    order,
    updatedAt: timestamp,
  }))
}

function deleteCategoryChanges(
  category: Category,
  items: Item[],
  otherCategoryId: string,
): { category: Category; items: Item[] } {
  const timestamp = Date.now()
  return {
    category: { ...category, deletedAt: timestamp, updatedAt: timestamp },
    items: items
      .filter((item) => item.categoryId === category.id)
      .map((item) => ({
        ...item,
        categoryId: otherCategoryId,
        updatedAt: timestamp,
      })),
  }
}

export function CategoryManager({
  open,
  onClose,
  repository,
}: CategoryManagerProps) {
  const categoriesQuery = useCategories(repository)
  const itemsQuery = useItems(repository)
  const actions = useActions(repository)
  const [newName, setNewName] = useState('')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  )
  const [editingName, setEditingName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const savingRef = useRef(false)
  const categories = [...(categoriesQuery.data ?? [])].sort(
    (first, second) =>
      first.order - second.order ||
      first.name.localeCompare(second.name, 'pl', { sensitivity: 'base' }),
  )
  const dataUnavailable =
    categoriesQuery.hasError ||
    itemsQuery.hasError ||
    (!categoriesQuery.isLoading && !categoriesQuery.data) ||
    (!itemsQuery.isLoading && !itemsQuery.data)
  const isLoading = categoriesQuery.isLoading || itemsQuery.isLoading
  const canManage = !isLoading && !dataUnavailable && !isSaving

  function validateName(name: string, editingId?: string): string | null {
    if (!name.trim()) {
      return strings.categoryNameRequired
    }

    if (
      categories.some(
        (category) =>
          category.id !== editingId &&
          normalizeName(category.name) === normalizeName(name),
      )
    ) {
      return strings.categoryNameExists
    }

    return null
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current) {
      return
    }
    const validationError = validateName(newName)
    if (validationError) {
      setError(validationError)
      setSuccess(null)
      return
    }

    const category = createCategory(
      newName.trim(),
      categories.reduce(
        (maxOrder, current) => Math.max(maxOrder, current.order),
        -1,
      ) + 1,
    )

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    setSuccess(null)
    try {
      await actions.upsertCategory(category)
      setNewName('')
      setSuccess(strings.categoryAdded)
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError, strings.categoryAddFailed))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  function startEditing(category: Category) {
    if (category.name === strings.otherCategory) {
      return
    }

    setEditingCategoryId(category.id)
    setEditingName(category.name)
    setError(null)
    setSuccess(null)
  }

  async function handleRename(
    event: FormEvent<HTMLFormElement>,
    category: Category,
  ) {
    event.preventDefault()
    if (savingRef.current) {
      return
    }
    const validationError = validateName(editingName, category.id)
    if (validationError) {
      setError(validationError)
      setSuccess(null)
      return
    }

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    setSuccess(null)
    try {
      await actions.upsertCategory(renameCategory(category, editingName.trim()))
      setEditingCategoryId(null)
      setSuccess(strings.categorySaved)
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError, strings.categorySaveFailed))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function handleMove(category: Category, direction: -1 | 1) {
    if (savingRef.current) {
      return
    }
    const index = categories.findIndex(({ id }) => id === category.id)
    const targetIndex = index + direction
    if (index < 0 || targetIndex < 0 || targetIndex >= categories.length) {
      return
    }

    const reordered = [...categories]
    ;[reordered[index], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[index],
    ]
    savingRef.current = true
    setIsSaving(true)
    setError(null)
    setSuccess(null)
    try {
      await actions.bulkApply({
        categories: reorderCategories(reordered),
      })
      setSuccess(strings.categorySaved)
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError, strings.categoryOrderFailed))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    if (savingRef.current) {
      return
    }
    if (
      !pendingDelete ||
      pendingDelete.name === strings.otherCategory ||
      !itemsQuery.data
    ) {
      return
    }

    const otherCategory = categories.find(
      (category) => category.name === strings.otherCategory,
    )
    if (!otherCategory) {
      setError(strings.categoriesUnavailable)
      setPendingDelete(null)
      return
    }

    const changes = deleteCategoryChanges(
      pendingDelete,
      itemsQuery.data,
      otherCategory.id,
    )

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    setSuccess(null)
    try {
      await actions.updateItems(
        changes.items.map((item) => ({
          id: item.id,
          changes: { categoryId: item.categoryId },
          expectedRevision: item.revision ?? 0,
          baseItem: item,
        })),
      )
      await actions.bulkApply({ categories: [changes.category] })
      setPendingDelete(null)
      setSuccess(strings.categoryDeleted)
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError, strings.categoryDeleteFailed))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  return (
    <Sheet onClose={onClose} open={open} title={strings.categoryManager}>
      {isLoading ? (
        <p role="status">{strings.categoryManagerLoading}</p>
      ) : dataUnavailable ? (
        <p role="alert">{strings.categoryLoadError}</p>
      ) : (
        <>
          <form className="mb-4 flex min-w-0 gap-2" onSubmit={handleAdd}>
            <label className="sr-only" htmlFor="new-category-name">
              {strings.categoryName}
            </label>
            <input
              aria-invalid={
                error === strings.categoryNameRequired ||
                error === strings.categoryNameExists
              }
              aria-required="true"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              id="new-category-name"
              onChange={(event) => {
                setNewName(event.currentTarget.value)
                setError(null)
                setSuccess(null)
              }}
              value={newName}
            />
            <Button disabled={!canManage} type="submit">
              {strings.addItem}
            </Button>
          </form>

          <ol aria-label={strings.categoryManager} className="space-y-2">
            {categories.map((category, index) => {
              const isProtected = category.name === strings.otherCategory
              const isEditing = editingCategoryId === category.id

              return (
                <li
                  className="flex flex-wrap items-center gap-1.5 rounded-[var(--ui-control-radius)] border border-slate-200 p-2 dark:border-slate-700"
                  key={category.id}
                >
                  {isEditing ? (
                    <form
                      className="flex min-w-0 flex-1 gap-2"
                      onSubmit={(event) => void handleRename(event, category)}
                    >
                      <label
                        className="sr-only"
                        htmlFor={`edit-category-${category.id}`}
                      >
                        {strings.categoryName}
                      </label>
                      <input
                        autoFocus
                        aria-invalid={
                          error === strings.categoryNameRequired ||
                          error === strings.categoryNameExists
                        }
                        aria-required="true"
                        className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                        id={`edit-category-${category.id}`}
                        onChange={(event) => {
                          setEditingName(event.currentTarget.value)
                          setError(null)
                          setSuccess(null)
                        }}
                        value={editingName}
                      />
                      <Button disabled={!canManage} type="submit">
                        {strings.saveCategory}
                      </Button>
                      <Button
                        disabled={isSaving}
                        onClick={() => setEditingCategoryId(null)}
                        variant="secondary"
                      >
                        {strings.cancel}
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1">{category.name}</span>
                      <Button
                        aria-label={
                          isProtected
                            ? strings.categoryProtectedName
                            : `${strings.edit} ${category.name}`
                        }
                        disabled={!canManage || isProtected}
                        onClick={() => startEditing(category)}
                        variant="secondary"
                      >
                        {strings.edit}
                      </Button>
                      <Button
                        aria-label={strings.categoryMoveUp(category.name)}
                        className="w-11 px-0"
                        disabled={!canManage || index === 0}
                        onClick={() => void handleMove(category, -1)}
                        variant="secondary"
                      >
                        ↑
                      </Button>
                      <Button
                        aria-label={strings.categoryMoveDown(category.name)}
                        className="w-11 px-0"
                        disabled={!canManage || index === categories.length - 1}
                        onClick={() => void handleMove(category, 1)}
                        variant="secondary"
                      >
                        ↓
                      </Button>
                      <Button
                        aria-label={strings.deleteCategory(category.name)}
                        disabled={!canManage || isProtected}
                        onClick={() => {
                          setPendingDelete(category)
                          setError(null)
                          setSuccess(null)
                        }}
                        variant="danger"
                      >
                        {strings.delete}
                      </Button>
                    </>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p
          className="mt-3 text-sm text-green-700 dark:text-green-300"
          role="status"
        >
          {success}
        </p>
      )}

      {pendingDelete && (
        <Dialog
          onClose={() => setPendingDelete(null)}
          open
          title={strings.categoryDeleteTitle(pendingDelete.name)}
        >
          <p>
            {strings.categoryDeleteConfirmation(
              pendingDelete.name,
              itemsQuery.data?.filter(
                (item) => item.categoryId === pendingDelete.id,
              ).length ?? 0,
            )}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              disabled={isSaving}
              onClick={() => setPendingDelete(null)}
              variant="secondary"
            >
              {strings.cancel}
            </Button>
            <Button
              disabled={!canManage}
              onClick={() => void handleDelete()}
              variant="danger"
            >
              {strings.delete}
            </Button>
          </div>
        </Dialog>
      )}
    </Sheet>
  )
}
