import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'
import { Toast } from './Toast'

afterEach(cleanup)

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

  it('renders the floating undo toast controls and countdown', () => {
    const onUndo = vi.fn()
    const onClose = vi.fn()

    render(
      <Toast
        durationMs={5000}
        floating
        message="„Mleko” usunięto z listy."
        onClose={onClose}
        onUndo={onUndo}
        title="Produkt usunięty"
      />,
    )

    expect(
      screen.getByRole('heading', { name: 'Produkt usunięty' }),
    ).toBeInTheDocument()
    expect(screen.getByText('„Mleko” usunięto z listy.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Przywróć' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Zamknij powiadomienie' }),
    ).toBeVisible()
    expect(screen.getByRole('status').parentElement).toHaveClass('fixed')
    expect(
      screen.getByRole('status').querySelector('[aria-hidden="true"]'),
    ).toHaveClass('animate-[toast-progress_linear_forwards]')

    fireEvent.click(screen.getByRole('button', { name: 'Przywróć' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Zamknij powiadomienie' }),
    )
    expect(onUndo).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('supports closing only through X when backdrop and Escape are disabled', () => {
    const onClose = vi.fn()

    render(
      <Dialog
        closeOnBackdrop={false}
        closeOnEscape={false}
        open
        onClose={onClose}
        title="Dodaj produkt"
      >
        <p>Treść formularza</p>
      </Dialog>,
    )

    const backdrop = screen.getByRole('dialog', {
      name: 'Dodaj produkt',
    }).parentElement
    if (backdrop) {
      fireEvent.mouseDown(backdrop)
    }
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Zamknij' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('supports top placement for a mobile add dialog', () => {
    render(
      <Dialog
        open
        onClose={() => undefined}
        placement="top"
        title="Dodaj produkt"
      >
        <p>Treść formularza</p>
      </Dialog>,
    )

    expect(
      screen.getByRole('dialog', { name: 'Dodaj produkt' }).parentElement,
    ).toHaveClass('items-start')
  })
})
