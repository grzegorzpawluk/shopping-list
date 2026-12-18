import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'
import { Toast } from './Toast'

describe('shared UI components', () => {
  it('announces a dialog and closes it with Escape', () => {
    const onClose = vi.fn()

    render(
      <Dialog open onClose={onClose} title="Potwierdzenie">
        <p>Treść okna</p>
      </Dialog>,
    )

    expect(
      screen.getByRole('dialog', { name: 'Potwierdzenie' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zamknij' })).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('calls the undo action from the toast', () => {
    const onUndo = vi.fn()

    render(<Toast message="Produkt usunięty" onUndo={onUndo} />)

    fireEvent.click(screen.getByRole('button', { name: 'Cofnij' }))
    expect(onUndo).toHaveBeenCalledOnce()
  })
})
