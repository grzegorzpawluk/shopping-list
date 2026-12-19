import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('./components/PwaUpdatePrompt', () => ({
  PwaUpdatePrompt: () => null,
}))

describe('App', () => {
  it('renders the heading and FAB without a visible add form', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Lista zakupów' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Dodaj produkt' })).toBeVisible()
    expect(
      screen.queryByRole('dialog', { name: 'Dodaj produkt' }),
    ).not.toBeInTheDocument()
  })
})
