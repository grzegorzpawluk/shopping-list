import { CreateItemModal } from './features/items/CreateItemModal'
import { ItemList } from './features/items/ItemList'
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt'
import { strings } from './lib/strings'

function App() {
  return (
    <main className="min-h-screen bg-slate-50 pb-24 text-slate-950 dark:bg-slate-950 dark:text-white">
      <PwaUpdatePrompt />
      <header className="mx-auto max-w-3xl px-3 py-3 sm:px-4 sm:py-4">
        <h1 className="text-xl font-bold sm:text-2xl">{strings.appTitle}</h1>
      </header>
      <ItemList />
      <CreateItemModal />
    </main>
  )
}

export default App
