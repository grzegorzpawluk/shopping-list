import { useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import type { ListRepository } from '../../data/repository'
import type { ExportFile } from '../../data/types'
import { strings } from '../../lib/strings'
import {
  buildImportChanges,
  createExportFile,
  parseExportFile,
  type ImportMode,
} from '../../lib/schema'
import { useActions } from '../useActions'
import { useCategories } from '../categories/hooks/useCategories'
import { useItems } from '../items/hooks/useItems'

interface ImportExportDialogProps {
  open: boolean
  onClose: () => void
  repository?: ListRepository
}

export function ImportExportDialog({
  open,
  onClose,
  repository,
}: ImportExportDialogProps) {
  const itemsQuery = useItems(repository)
  const categoriesQuery = useCategories(repository)
  const actions = useActions(repository)
  const [pendingImport, setPendingImport] = useState<ExportFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const savingRef = useRef(false)

  function handleExport() {
    if (!itemsQuery.data || !categoriesQuery.data) {
      setError(strings.transferDataUnavailable)
      return
    }

    const exportFile = createExportFile(categoriesQuery.data, itemsQuery.data)
    const blob = new Blob([JSON.stringify(exportFile, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `shopping-list-${new Date(exportFile.exportedAt)
      .toISOString()
      .slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    setError(null)
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    try {
      const parsed = parseExportFile(JSON.parse(await file.text()))
      setPendingImport(parsed)
      setError(null)
    } catch (importError: unknown) {
      setPendingImport(null)
      setError(
        importError instanceof Error
          ? importError.message
          : strings.importInvalidFile,
      )
    }
  }

  async function handleImport(mode: ImportMode) {
    if (
      !pendingImport ||
      !itemsQuery.data ||
      !categoriesQuery.data ||
      isSaving ||
      savingRef.current
    ) {
      return
    }

    savingRef.current = true
    setIsSaving(true)
    setError(null)
    try {
      const changes = buildImportChanges(
        categoriesQuery.data,
        itemsQuery.data,
        pendingImport,
        mode,
      )
      await actions.bulkApply(changes)
      setPendingImport(null)
    } catch (importError: unknown) {
      setError(
        importError instanceof Error
          ? importError.message
          : strings.importFailed,
      )
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={strings.transferTitle}>
      <div className="space-y-3">
        <Button
          className="w-full"
          disabled={!itemsQuery.data || !categoriesQuery.data}
          onClick={handleExport}
        >
          {strings.exportList}
        </Button>

        <label className="block text-sm font-medium">
          {strings.importList}
          <input
            accept="application/json,.json"
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base dark:border-slate-600"
            onChange={(event) => void handleFile(event)}
            type="file"
          />
        </label>

        {pendingImport && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-sm">{strings.importChoice}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                disabled={isSaving}
                onClick={() => void handleImport('replace')}
                variant="danger"
              >
                {strings.importReplace}
              </Button>
              <Button
                disabled={isSaving}
                onClick={() => void handleImport('merge')}
              >
                {strings.importMerge}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p className="text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
