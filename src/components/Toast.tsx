import { Button } from './Button'
import { strings } from '../lib/strings'

interface ToastProps {
  message: string
  onUndo: () => void
}

export function Toast({ message, onUndo }: ToastProps) {
  return (
    <div
      aria-atomic="true"
      aria-live="polite"
      className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--ui-control-radius)] border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white shadow-lg"
      role="status"
    >
      <span>{message}</span>
      <Button className="underline" onClick={onUndo} variant="primary">
        {strings.undo}
      </Button>
    </div>
  )
}
