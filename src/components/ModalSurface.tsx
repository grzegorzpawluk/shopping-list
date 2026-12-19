import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from './Button'
import { strings } from '../lib/strings'

interface ModalSurfaceProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  placement: 'center' | 'bottom'
}

export function ModalSurface({
  open,
  title,
  onClose,
  children,
  placement,
}: ModalSurfaceProps) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    closeButtonRef.current?.focus()
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [onClose, open])

  if (!open) {
    return null
  }

  const placementClasses =
    placement === 'bottom'
      ? 'items-end justify-center'
      : 'items-center justify-center p-4'
  const panelClasses =
    placement === 'bottom'
      ? 'w-full max-w-2xl rounded-t-[var(--ui-panel-radius)] pb-[calc(1rem+env(safe-area-inset-bottom))]'
      : 'w-full max-w-lg rounded-[var(--ui-panel-radius)]'

  return (
    <div className={`fixed inset-0 z-50 flex bg-black/50 ${placementClasses}`}>
      <section
        aria-labelledby={titleId}
        aria-modal="true"
        className={`max-h-[88vh] overflow-y-auto bg-white p-4 text-slate-950 shadow-xl sm:p-5 dark:bg-slate-900 dark:text-white ${panelClasses}`}
        role="dialog"
      >
        <header className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <h2 className="min-w-0 text-lg font-semibold sm:text-xl" id={titleId}>
            {title}
          </h2>
          <Button
            aria-label={strings.close}
            className="shrink-0 px-3"
            onClick={onClose}
            ref={closeButtonRef}
            variant="secondary"
          >
            {strings.close}
          </Button>
        </header>
        {children}
      </section>
    </div>
  )
}
