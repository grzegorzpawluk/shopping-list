import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

afterEach(cleanup)

vi.mock('./components/PwaUpdatePrompt', () => ({
  PwaUpdatePrompt: () => null,
}))

describe('App', () => {
  it('renders the heading and FAB without a visible add form', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Lista zakupów' })).toBeVisible()
    expect(screen.getByText('Tryb lokalny')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Dodaj produkt' })).toBeVisible()
    expect(
      screen.queryByRole('dialog', { name: 'Dodaj produkt' }),
    ).not.toBeInTheDocument()
  })

  it('opens accessible synchronization details for local storage', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(
      screen.getByRole('button', {
        name: 'Status synchronizacji: Tryb lokalny. Pokaż szczegóły.',
      }),
    )

    expect(
      screen.getByRole('dialog', { name: 'Stan synchronizacji' }),
    ).toBeVisible()
    expect(screen.getByText('Lokalnie na tym urządzeniu')).toBeVisible()
    expect(
      screen.getByText('Dane są przechowywane tylko na tym urządzeniu.'),
    ).toBeVisible()
  })
})
