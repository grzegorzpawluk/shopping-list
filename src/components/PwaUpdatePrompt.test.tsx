import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { RegisterSWOptions } from 'vite-plugin-pwa/types'
import { PwaUpdatePrompt } from './PwaUpdatePrompt'
import { strings } from '../lib/strings'

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: vi.fn(),
}))

const mockedUseRegisterSW = vi.mocked(useRegisterSW)
const updateServiceWorker = vi.fn<() => Promise<void>>()
const setNeedRefresh = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  updateServiceWorker.mockResolvedValue(undefined)
  mockedUseRegisterSW.mockReturnValue({
    needRefresh: [false, setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker,
  })
})

afterEach(() => {
  cleanup()
})

describe('PwaUpdatePrompt', () => {
  it('does not render a prompt when there is no waiting update', () => {
    render(<PwaUpdatePrompt />)

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows update controls only when an update is waiting', () => {
    mockedUseRegisterSW.mockReturnValue({
      needRefresh: [true, setNeedRefresh],
      offlineReady: [false, vi.fn()],
      updateServiceWorker,
    })

    render(<PwaUpdatePrompt />)

    expect(screen.getByRole('status')).toHaveTextContent(
      strings.pwaUpdateAvailable,
    )
    expect(
      screen.getByRole('button', { name: strings.pwaUpdateNow }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: strings.pwaUpdateLater }),
    ).toBeVisible()
  })

  it('applies the update or dismisses the prompt for later', async () => {
    const user = userEvent.setup()
    mockedUseRegisterSW.mockReturnValue({
      needRefresh: [true, setNeedRefresh],
      offlineReady: [false, vi.fn()],
      updateServiceWorker,
    })

    render(<PwaUpdatePrompt />)

    await user.click(screen.getByRole('button', { name: strings.pwaUpdateNow }))
    expect(updateServiceWorker).toHaveBeenCalledWith(true)

    await user.click(
      screen.getByRole('button', { name: strings.pwaUpdateLater }),
    )
    expect(setNeedRefresh).toHaveBeenCalledWith(false)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('reports a service worker registration failure', () => {
    let onRegisterError: RegisterSWOptions['onRegisterError']
    mockedUseRegisterSW.mockImplementation((options) => {
      onRegisterError = options?.onRegisterError
      return {
        needRefresh: [false, setNeedRefresh],
        offlineReady: [false, vi.fn()],
        updateServiceWorker,
      }
    })

    const { rerender } = render(<PwaUpdatePrompt />)
    onRegisterError?.(new Error('registration failed'))
    rerender(<PwaUpdatePrompt />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      strings.pwaRegistrationFailed,
    )
  })

  it('reports an update failure', async () => {
    const user = userEvent.setup()
    mockedUseRegisterSW.mockReturnValue({
      needRefresh: [true, setNeedRefresh],
      offlineReady: [false, vi.fn()],
      updateServiceWorker: vi
        .fn()
        .mockRejectedValue(new Error('update failed')),
    })

    render(<PwaUpdatePrompt />)
    await user.click(screen.getByRole('button', { name: strings.pwaUpdateNow }))

    expect(screen.getByRole('alert')).toHaveTextContent(strings.pwaUpdateFailed)
  })
})
