import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './Button'
import { strings } from '../lib/strings'

export function PwaUpdatePrompt() {
  const [dismissed, setDismissed] = useState(false)
  const [registrationError, setRegistrationError] = useState(false)
  const [updateError, setUpdateError] = useState(false)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError: () => setRegistrationError(true),
  })

  async function handleUpdate() {
    setUpdateError(false)
    try {
      await updateServiceWorker(true)
    } catch {
      setUpdateError(true)
    }
  }

  if (registrationError) {
    return (
      <p
        className="mx-auto mt-3 max-w-3xl px-3 text-sm text-red-700 sm:px-4 dark:text-red-300"
        role="alert"
      >
        {strings.pwaRegistrationFailed}
      </p>
    )
  }

  if (!needRefresh || dismissed) {
    return null
  }

  return (
    <section
      aria-label={strings.pwaUpdateAvailable}
      className="mx-auto mt-3 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-slate-950 dark:border-blue-800 dark:bg-blue-950 dark:text-white"
      role="status"
    >
      <div className="min-w-0 flex-1">
        <p>{strings.pwaUpdateAvailable}</p>
        {updateError && (
          <p className="mt-1 text-red-700 dark:text-red-300" role="alert">
            {strings.pwaUpdateFailed}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void handleUpdate()}>
          {strings.pwaUpdateNow}
        </Button>
        <Button
          onClick={() => {
            setDismissed(true)
            setNeedRefresh(false)
          }}
          variant="secondary"
        >
          {strings.pwaUpdateLater}
        </Button>
      </div>
    </section>
  )
}
