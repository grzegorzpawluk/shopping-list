import { useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import type { ItemChanges, ListRepository } from '../../data/repository'
import type { Item } from '../../data/types'
import { resetItems, type ResetMode } from '../../lib/reset'
import { strings } from '../../lib/strings'
import { useActions } from '../useActions'

interface NewMonthDialogProps {
  open: boolean
  onClose: () => void
  items: readonly Item[]
  onApplied: (beforeReset: Item[], message: string) => void
  repository?: ListRepository
}

export function NewMonthDialog({
  open,
  onClose,
  items,
  onApplied,
  repository,
}: NewMonthDialogProps) {
  const actions = useActions(repository)
  const [mode, setMode] = useState<ResetMode>('uncheckAll')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const savingRef = useRef(false)

  async function handleConfirm() {
    if (savingRef.current) {
      return
    }
    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      const beforeReset = items.map((item) => ({ ...item }))
      const currentItems = new Map(items.map((item) => [item.id, item]))
      const updates = resetItems(items, mode).flatMap((updatedItem) => {
        const currentItem = currentItems.get(updatedItem.id)
        if (!currentItem) {
          throw new Error(
            `Cannot reset item "${updatedItem.id}": item was not found.`,
          )
        }

        const changes: ItemChanges = {}
        if (currentItem.checked !== updatedItem.checked) {
          changes.checked = updatedItem.checked
        }
        if (currentItem.deletedAt !== updatedItem.deletedAt) {
          changes.deletedAt = updatedItem.deletedAt
        }
        return Object.keys(changes).length > 0
          ? [
              {
                id: updatedItem.id,
                changes,
                expectedRevision: currentItem.revision ?? 0,
                baseItem: currentItem,
              },
            ]
          : []
      })
      await actions.updateItems(updates)
      onApplied(beforeReset, strings.resetCompleted)
      onClose()
    } catch (resetError: unknown) {
      setError(
        resetError instanceof Error ? resetError.message : strings.resetFailed,
      )
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={strings.newMonthTitle}>
      <div className="space-y-3">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{strings.resetChoice}</legend>
          <label className="flex min-h-11 items-start gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <input
              checked={mode === 'uncheckAll'}
              className="mt-1 size-4 accent-blue-700"
              onChange={() => setMode('uncheckAll')}
              type="radio"
            />
            <span>{strings.resetUncheckAll}</span>
          </label>
          <label className="flex min-h-11 items-start gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <input
              checked={mode === 'keepRecurring'}
              className="mt-1 size-4 accent-blue-700"
              onChange={() => setMode('keepRecurring')}
              type="radio"
            />
            <span>{strings.resetKeepRecurring}</span>
          </label>
        </fieldset>
        {error && (
          <p className="text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button disabled={isSaving} onClick={onClose} variant="secondary">
            {strings.cancel}
          </Button>
          <Button disabled={isSaving} onClick={() => void handleConfirm()}>
            {isSaving ? strings.resetting : strings.resetConfirm}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
