import type { ReactNode } from 'react'
import { ModalSurface } from './ModalSurface'

interface DialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  placement?: 'center' | 'top'
  fixedFooter?: boolean
}

export function Dialog({ placement = 'center', ...props }: DialogProps) {
  return <ModalSurface {...props} placement={placement} />
}
