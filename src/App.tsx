import { useCallback, useState } from 'react'
import { CreateItemModal } from './features/items/CreateItemModal'
import { ItemList } from './features/items/ItemList'
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt'
import { strings } from './lib/strings'
import { useAuth } from './features/sync/useAuth'
import { useActiveRepository } from './features/sync/useActiveRepository'
import { SyncStatusIndicator } from './features/sync/SyncStatusIndicator'

function App() {
  const auth = useAuth()
  const [repositoryUnavailable, setRepositoryUnavailable] = useState(false)
  const handleRepositoryInitializationError = useCallback(() => {
    setRepositoryUnavailable(true)
  }, [])
  const repository = useActiveRepository(
    auth,
    undefined,
    handleRepositoryInitializationError,
  )

  return (
    <main className="min-h-screen bg-slate-50 pb-24 text-slate-950 dark:bg-slate-950 dark:text-white">
      <PwaUpdatePrompt />
      <header className="mx-auto max-w-3xl px-3 py-3 sm:px-4 sm:py-4">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h1 className="min-w-0 whitespace-nowrap text-xl font-bold sm:text-2xl">
            {strings.appTitle}
          </h1>
          <SyncStatusIndicator repository={repository} />
        </div>
      </header>
      {repositoryUnavailable && (
        <p
          className="mx-auto mb-3 max-w-3xl px-3 text-sm text-red-700 dark:text-red-300 sm:px-4"
          role="alert"
        >
          {strings.sharedRepositoryUnavailable}
        </p>
      )}
      <ItemList auth={auth} repository={repository} />
      <CreateItemModal repository={repository} />
    </main>
  )
}

export default App
