import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the shopping list heading and add form', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Lista zakupów' })).toBeVisible()
    expect(
      screen.getByRole('textbox', { name: 'Nazwa produktu' }),
    ).toBeVisible()
  })
})
