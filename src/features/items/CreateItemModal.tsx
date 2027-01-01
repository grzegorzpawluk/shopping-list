import { useState } from 'react'
import type { ListRepository } from '../../data/repository'
import { strings } from '../../lib/strings'
import { useActiveRepository } from '../sync/useActiveRepository'
import { useAuth } from '../sync/useAuth'
import { ProductFormModal } from './ProductFormModal'

interface CreateItemModalProps {
  repository?: ListRepository
}

export function CreateItemModal({ repository }: CreateItemModalProps) {
  if (repository) {
    return <CreateItemModalContent repository={repository} />
  }
  return <CreateItemModalWithAuth />
}

function CreateItemModalWithAuth() {
  const auth = useAuth()
  const activeRepository = useActiveRepository(auth)
  return <CreateItemModalContent repository={activeRepository} />
}

function CreateItemModalContent({
  repository,
}: Required<CreateItemModalProps>) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        aria-label={strings.addItemTitle}
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center rounded-full bg-blue-700 text-3xl leading-none text-white shadow-lg transition-colors hover:bg-blue-800 active:bg-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
        onClick={() => setOpen(true)}
        type="button"
      >
        +
      </button>
      <ProductFormModal
        key={open ? 'create-open' : 'create-closed'}
        mode="create"
        onClose={() => setOpen(false)}
        open={open}
        repository={repository}
      />
    </>
  )
}
