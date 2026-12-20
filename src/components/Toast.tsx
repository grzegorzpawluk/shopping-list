import { Button } from './Button'
import { strings } from '../lib/strings'

interface ToastProps {
  message: string
  onUndo: () => void
  title?: string
  onClose?: () => void
  durationMs?: number
  floating?: boolean
  stacked?: boolean
  undoDisabled?: boolean
  closeDisabled?: boolean
  progressPaused?: boolean
  errorMessage?: string | null
  exiting?: boolean
}

export function Toast({
  message,
  onUndo,
  title,
  onClose,
  durationMs,
  floating = false,
  stacked = false,
  undoDisabled = false,
  closeDisabled = false,
  progressPaused = false,
  errorMessage,
  exiting = false,
}: ToastProps) {
  return (
    <div
      className={
        floating
          ? stacked
            ? 'relative w-full'
            : 'pointer-events-none fixed right-[calc(env(safe-area-inset-right)+0.75rem)] top-[calc(env(safe-area-inset-top)+0.75rem)] z-[60] w-[calc(100vw-env(safe-area-inset-left)-env(safe-area-inset-right)-1.5rem)] max-w-sm'
          : undefined
      }
    >
      <div
        aria-atomic="true"
        aria-live="polite"
        className={`relative overflow-hidden rounded-[var(--ui-control-radius)] border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white shadow-lg ${
          floating
            ? exiting
              ? 'pointer-events-none motion-safe:animate-[toast-exit_120ms_ease-in_forwards]'
              : 'pointer-events-auto motion-safe:animate-[toast-enter_160ms_ease-out]'
            : ''
        }`}
        role="status"
      >
        {title ? (
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="font-semibold">{title}</h2>
            {onClose && (
              <Button
                aria-label={strings.closeNotification}
                className="min-w-11 px-2 text-lg leading-none"
                disabled={closeDisabled}
                onClick={onClose}
                variant="secondary"
              >
                ×
              </Button>
            )}
          </div>
        ) : null}
        <p className="break-words">{message}</p>
        <div className="mt-3 flex items-center gap-2">
          <Button
            className={
              floating ? 'flex-1 text-base font-semibold' : 'underline'
            }
            disabled={undoDisabled}
            onClick={onUndo}
            variant="primary"
          >
            {floating ? strings.restoreItem : strings.undo}
          </Button>
        </div>
        {errorMessage ? (
          <p className="mt-2 text-sm text-red-200" role="alert">
            {errorMessage}
          </p>
        ) : null}
        {floating && durationMs !== undefined ? (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1 origin-left animate-[toast-progress_linear_forwards] bg-blue-400"
            style={{
              animationDuration: `${durationMs}ms`,
              animationPlayState: progressPaused ? 'paused' : 'running',
            }}
          />
        ) : null}
      </div>
    </div>
  )
}
