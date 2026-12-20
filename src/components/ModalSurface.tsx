import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from './Button'
import { strings } from '../lib/strings'

interface ModalSurfaceProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  placement: 'center' | 'bottom' | 'top'
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  fixedFooter?: boolean
}

export function ModalSurface({
  open,
  title,
  onClose,
  children,
  placement,
  closeOnBackdrop = true,
  closeOnEscape = true,
  fixedFooter = false,
}: ModalSurfaceProps) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) {
      return
    }

    const viewport = window.visualViewport
    const updateViewport = () => {
      if (panelRef.current) {
        if (placement === 'top') {
          panelRef.current.style.top = `${viewport?.offsetTop ?? 0}px`
        }
        panelRef.current.style.maxHeight = `calc(${
          viewport?.height ?? window.innerHeight
        }px - 1.5rem - env(safe-area-inset-top))`

        const activeElement =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null
        if (
          activeElement &&
          panelRef.current.contains(activeElement) &&
          typeof activeElement.scrollIntoView === 'function'
        ) {
          activeElement.scrollIntoView({ block: 'nearest' })
        }
      }
    }
    updateViewport()
    viewport?.addEventListener('resize', updateViewport)
    viewport?.addEventListener('scroll', updateViewport)
    window.addEventListener('resize', updateViewport)

    return () => {
      viewport?.removeEventListener('resize', updateViewport)
      viewport?.removeEventListener('scroll', updateViewport)
      window.removeEventListener('resize', updateViewport)
    }
  }, [open, placement])

  useEffect(() => {
    if (!open) {
      return
    }

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const handleKeyDown = (event: KeyboardEvent) => {
      if (closeOnEscape && event.key === 'Escape') {
        onCloseRef.current()
      }
    }

    const panel = closeButtonRef.current?.closest('[role="dialog"]')
    const initialFocus =
      panel?.querySelector<HTMLElement>('[data-autofocus="true"]') ??
      closeButtonRef.current
    initialFocus?.focus()
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [closeOnEscape, open])

  if (!open) {
    return null
  }

  const placementClasses =
    placement === 'bottom'
      ? 'items-end justify-center'
      : placement === 'top'
        ? 'items-start justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:items-center sm:p-4'
        : 'items-center justify-center p-4'
  const panelClasses =
    placement === 'bottom'
      ? 'w-full max-w-2xl rounded-t-[var(--ui-panel-radius)] pb-[calc(1rem+env(safe-area-inset-bottom))]'
      : 'w-full max-w-lg rounded-[var(--ui-panel-radius)]'

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/50 ${placementClasses}`}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <section
        aria-labelledby={titleId}
        aria-modal="true"
        className={`flex min-h-0 flex-col overflow-hidden bg-white p-4 text-slate-950 shadow-xl sm:p-5 dark:bg-slate-900 dark:text-white ${panelClasses}`}
        ref={panelRef}
        role="dialog"
      >
        <header className="mb-3 flex min-w-0 shrink-0 items-center justify-between gap-2">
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
            ×
          </Button>
        </header>
        <div
          className={
            fixedFooter
              ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
              : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'
          }
        >
          {children}
        </div>
      </section>
    </div>
  )
}
