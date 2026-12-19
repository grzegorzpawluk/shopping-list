import type { ReactNode } from 'react'
import { ModalSurface } from './ModalSurface'

interface DialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
}

export function Dialog(props: DialogProps) {
  return <ModalSurface {...props} placement="center" />
}
