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
      className="flex items-center justify-between gap-4 rounded-lg bg-slate-900 p-3 text-white shadow-lg"
      role="status"
    >
      <span>{message}</span>
      <Button className="underline" onClick={onUndo} variant="primary">
        {strings.undo}
      </Button>
    </div>
  )
}
