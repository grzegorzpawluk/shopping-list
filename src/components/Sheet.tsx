import type { ReactNode } from 'react'
import { ModalSurface } from './ModalSurface'

interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

export function Sheet(props: SheetProps) {
  return <ModalSurface {...props} placement="bottom" />
}
