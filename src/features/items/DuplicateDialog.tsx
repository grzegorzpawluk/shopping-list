import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import type { Item } from '../../data/types'
import type { MergeQtyResult } from '../../lib/duplicates'
import { strings } from '../../lib/strings'

interface DuplicateDialogProps {
  existing: Item
  incoming: Item
  mergeResult: MergeQtyResult
  isSaving: boolean
  mergeLabel: string
  separateLabel: string
  description?: string
  error?: string | null
  onMerge: () => void
  onSeparate: () => void
  onCancel: () => void
}

export function DuplicateDialog({
  existing,
  incoming,
  mergeResult,
  isSaving,
  mergeLabel,
  separateLabel,
  description,
  error,
  onMerge,
  onSeparate,
  onCancel,
}: DuplicateDialogProps) {
  return (
    <Dialog
      open
      onClose={onCancel}
      title={strings.duplicateTitle(existing.name, existing.qty, existing.unit)}
    >
      <div className="space-y-3">
        {description && <p>{description}</p>}
        {mergeResult.kind === 'merged' ? (
          <p>
            {strings.duplicateCombinedQuantity(
              mergeResult.qty,
              mergeResult.unit,
            )}
          </p>
        ) : (
          <p>
            {strings.duplicateIncompatibleUnits(incoming.unit, existing.unit)}
          </p>
        )}
        {existing.checked && mergeResult.kind === 'merged' && (
          <p>{strings.duplicateWillRestore}</p>
        )}
        {error && (
          <p className="text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {mergeResult.kind === 'merged' && (
            <Button disabled={isSaving} onClick={onMerge}>
              {existing.checked ? strings.restoreAndMerge : mergeLabel}
            </Button>
          )}
          <Button disabled={isSaving} onClick={onSeparate} variant="secondary">
            {separateLabel}
          </Button>
          <Button disabled={isSaving} onClick={onCancel} variant="secondary">
            {strings.cancel}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
