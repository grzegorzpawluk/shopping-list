import { AddItemBar } from './features/items/AddItemBar'
import { strings } from './lib/strings'

function App() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-white">
      <header className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-2xl font-bold">{strings.appTitle}</h1>
      </header>
      <AddItemBar />
    </main>
  )
}

export default App
